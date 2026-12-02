import { useEffect, useState } from 'react';
import { BarcodeFormat, BarcodeScanner } from '@capacitor-mlkit/barcode-scanning';
import { Camera, Link2, ShieldCheck, Wifi } from 'lucide-react';
import { api, configureServerApiOrigin } from '../services/api';
import { clearServerApiOrigin, getServerApiOrigin, parsePairingLink } from '../utils/serverConnection';
import type { UserProfile } from '../types';

interface MobileConnectionSetupProps {
  onConnected: (user: UserProfile) => void;
  initialError?: string;
}

export function MobileConnectionSetup({ onConnected, initialError }: MobileConnectionSetupProps) {
  const [pairingLink, setPairingLink] = useState('');
  const [error, setError] = useState(initialError || '');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (initialError) setError(initialError);
  }, [initialError]);

  const connectFromLink = async (value: string) => {
    setError('');
    setNotice('');
    setBusy(true);
    let previousOrigin: string | null = null;
    try {
      previousOrigin = getServerApiOrigin();
      const { apiOrigin, pairingToken } = parsePairingLink(value);
      configureServerApiOrigin(apiOrigin);
      const result = await api.exchangePairingToken(pairingToken, 'AppVet Android');
      onConnected(result.user);
    } catch (connectError) {
      if (previousOrigin) configureServerApiOrigin(previousOrigin);
      else clearServerApiOrigin();
      setError(connectError instanceof Error ? connectError.message : 'No se pudo vincular con la clínica.');
    } finally {
      setBusy(false);
    }
  };

  const handleScan = async () => {
    setError('');
    setNotice('');
    setBusy(true);
    try {
      const { supported } = await BarcodeScanner.isSupported();
      if (!supported) {
        throw new Error('Este dispositivo no ofrece cámara compatible para escanear el QR.');
      }

      const { available } = await BarcodeScanner.isGoogleBarcodeScannerModuleAvailable();
      if (!available) {
        await BarcodeScanner.installGoogleBarcodeScannerModule();
        setNotice('El componente de escaneo se está instalando. Cuando termine, vuelve a escanear el QR.');
        return;
      }

      const { barcodes } = await BarcodeScanner.scan({
        formats: [BarcodeFormat.QrCode],
        autoZoom: true,
      });
      const qrValue = barcodes.find((barcode) => barcode.rawValue)?.rawValue;
      if (!qrValue) throw new Error('No se leyó ningún código QR.');
      setPairingLink(qrValue);
      await connectFromLink(qrValue);
    } catch (scanError) {
      setError(scanError instanceof Error ? scanError.message : 'No se pudo escanear el QR.');
    } finally {
      setBusy(false);
    }
  };

  const handleManualConnect = async (event: { preventDefault: () => void }) => {
    event.preventDefault();
    await connectFromLink(pairingLink);
  };

  return (
    <main className="grid min-h-screen place-items-center bg-sky-50 px-4 py-8">
      <section className="w-full max-w-md rounded-3xl border border-sky-100 bg-white p-6 shadow-lg">
        <div className="mb-5 flex items-center gap-3">
          <div className="rounded-2xl bg-sky-100 p-3 text-sky-800"><Wifi /></div>
          <div>
            <p className="text-xs font-bold uppercase tracking-widest text-sky-700">AppVet Android · LAN</p>
            <h1 className="text-xl font-bold text-slate-800">Conectar con la clínica</h1>
          </div>
        </div>
        <p className="mb-5 text-sm text-slate-600">
          Conecta el teléfono a la misma red Wi-Fi que la PC. En AppVet de escritorio, abre “Conectar Celular” y escanea su QR temporal.
        </p>

        <button
          type="button"
          onClick={handleScan}
          disabled={busy}
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-sky-700 px-4 py-3 font-semibold text-white hover:bg-sky-800 disabled:cursor-wait disabled:opacity-60"
        >
          <Camera className="h-5 w-5" />
          {busy ? 'Conectando…' : 'Escanear QR de la PC'}
        </button>

        <div className="my-5 flex items-center gap-3 text-xs text-slate-400">
          <span className="h-px flex-1 bg-slate-200" />
          <span>o pega el enlace del QR</span>
          <span className="h-px flex-1 bg-slate-200" />
        </div>

        <form onSubmit={handleManualConnect} className="space-y-3">
          <textarea
            required
            value={pairingLink}
            onChange={(event) => setPairingLink(event.target.value)}
            placeholder="http://192.168.x.x:5173/?mode=mobile&pairing_token=…"
            className="min-h-24 w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-xs outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-100"
          />
          <button
            type="submit"
            disabled={busy || !pairingLink.trim()}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-sky-200 bg-sky-50 px-4 py-2.5 text-sm font-semibold text-sky-900 hover:bg-sky-100 disabled:opacity-50"
          >
            <Link2 className="h-4 w-4" /> Vincular dispositivo
          </button>
        </form>

        {notice && <p role="status" className="mt-4 rounded-xl bg-sky-50 p-3 text-sm text-sky-900">{notice}</p>}
        {error && <p role="alert" className="mt-4 rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}
        <p className="mt-5 flex items-start gap-2 border-t border-slate-100 pt-4 text-xs text-slate-500">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-sky-700" />
          El QR vence en 5 minutos y se usa una sola vez. La conexión HTTP es solo para una red local confiable; no publiques estos servicios.
        </p>
      </section>
    </main>
  );
}
