import { useCallback, useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { QrCode, Smartphone, Wifi, X, Check, Copy, RefreshCw, ShieldCheck } from 'lucide-react';
import { api } from '../services/api';
import type { SystemInfo } from '../types';

interface QRModalProps {
  systemInfo: SystemInfo | null;
  onClose: () => void;
}

export const QRModal = ({ systemInfo, onClose }: QRModalProps) => {
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [pairingToken, setPairingToken] = useState<string>('');
  const [expiresAt, setExpiresAt] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState<boolean>(false);

  const localIp = systemInfo?.localIp || window.location.hostname;
  const clientPort = systemInfo?.clientPort || 5173;
  const apiUrl = systemInfo?.apiUrl || `http://${localIp}:4000`;
  const mobileUrl = pairingToken
    ? `http://${localIp}:${clientPort}/?mode=mobile&pairing_token=${encodeURIComponent(pairingToken)}&api_url=${encodeURIComponent(apiUrl)}`
    : `http://${localIp}:${clientPort}/?mode=mobile`;

  const generateNewQr = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await api.generateQrToken();
      setPairingToken(data.pairingToken);
      setExpiresAt(data.expiresAt);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo generar token de vinculación');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    generateNewQr();
  }, [generateNewQr]);

  useEffect(() => {
    if (!pairingToken) return;
    QRCode.toDataURL(mobileUrl, {
      width: 260,
      margin: 2,
      color: {
        dark: '#064e3b', // Verde Vet oscuro
        light: '#ffffff',
      },
    }).then(setQrDataUrl).catch(console.error);
  }, [mobileUrl, pairingToken]);

  const handleCopy = () => {
    navigator.clipboard.writeText(mobileUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in duration-200">
      <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full border border-vet-100 overflow-hidden">
        {/* Header */}
        <div className="bg-gradient-to-r from-vet-700 to-vet-600 px-6 py-4 flex items-center justify-between text-white">
          <div className="flex items-center space-x-2">
            <QrCode className="w-6 h-6" />
            <h3 className="font-semibold text-lg">Vincular Celular a la Clínica</h3>
          </div>
          <button 
            onClick={onClose}
            className="p-1 rounded-full hover:bg-white/20 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="p-6 text-center space-y-4">
          <div className="flex items-center justify-center space-x-2 flex-wrap gap-1.5">
            <div className="inline-flex items-center space-x-1.5 bg-vet-50 text-vet-800 text-xs font-medium px-3 py-1 rounded-full border border-vet-200">
              <Wifi className="w-3.5 h-3.5 text-vet-600" />
              <span>Red Wi-Fi Local</span>
            </div>
            <div className="inline-flex items-center space-x-1.5 bg-vet-900 text-vet-100 text-xs font-medium px-3 py-1 rounded-full">
              <ShieldCheck className="w-3.5 h-3.5 text-vet-300" />
              <span>Token 1 uso · 5 min</span>
            </div>
          </div>

          <p className="text-sm text-slate-600">
            Escanea este código desde el celular para vincularlo directamente a la clínica sin escribir IPs:
          </p>

          {error && (
            <div className="bg-red-50 border border-red-200 text-red-700 text-xs p-2.5 rounded-xl">
              {error}
            </div>
          )}

          {/* QR Container */}
          <div className="flex justify-center">
            <div className="p-3 bg-white border-2 border-vet-500/30 rounded-2xl shadow-md inline-block">
              {loading ? (
                <div className="w-56 h-56 flex items-center justify-center text-slate-400 text-sm">
                  Generando token seguro...
                </div>
              ) : qrDataUrl ? (
                <img src={qrDataUrl} alt="QR de conexión móvil" className="w-56 h-56 rounded-lg" />
              ) : (
                <div className="w-56 h-56 flex items-center justify-center text-slate-400">
                  Sin QR disponible
                </div>
              )}
            </div>
          </div>

          {expiresAt && (
            <div className="text-[11px] text-slate-500">
              Válido hasta las {new Date(expiresAt).toLocaleTimeString()} · Expira tras usarse una vez
            </div>
          )}

          {/* Direct URL Box */}
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 text-left">
            <div className="text-xs text-slate-500 font-medium mb-1 flex items-center justify-between">
              <span className="flex items-center space-x-1">
                <Smartphone className="w-3.5 h-3.5" />
                <span>Enlace seguro de emparejamiento:</span>
              </span>
              <button 
                onClick={handleCopy}
                disabled={!pairingToken}
                className="text-vet-700 hover:text-vet-800 flex items-center space-x-1 disabled:opacity-40"
              >
                {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copied ? 'Copiado' : 'Copiar'}</span>
              </button>
            </div>
            <div className="font-mono text-[11px] text-vet-900 bg-white p-2 rounded border border-slate-200 break-all select-all">
              {mobileUrl}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="bg-slate-50 px-6 py-3 border-t border-slate-100 flex items-center justify-between">
          <button
            onClick={generateNewQr}
            disabled={loading}
            className="inline-flex items-center space-x-1.5 px-3 py-2 text-xs font-medium text-vet-700 hover:bg-vet-50 rounded-lg border border-vet-200 transition-colors"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Generar Nuevo QR</span>
          </button>
          <button
            onClick={onClose}
            className="px-4 py-2 bg-vet-600 hover:bg-vet-700 text-white rounded-lg text-sm font-medium transition-colors shadow-sm"
          >
            Entendido
          </button>
        </div>
      </div>
    </div>
  );
};
