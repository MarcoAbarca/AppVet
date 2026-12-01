import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { QrCode, Smartphone, Wifi, X, Check, Copy } from 'lucide-react';
import type { SystemInfo } from '../types';

interface QRModalProps {
  systemInfo: SystemInfo | null;
  onClose: () => void;
}

export const QRModal = ({ systemInfo, onClose }: QRModalProps) => {
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [copied, setCopied] = useState<boolean>(false);

  const localIp = systemInfo?.localIp || window.location.hostname;
  const clientPort = systemInfo?.clientPort || 5173;
  const mobileUrl = `http://${localIp}:${clientPort}/?mode=mobile`;

  useEffect(() => {
    QRCode.toDataURL(mobileUrl, {
      width: 260,
      margin: 2,
      color: {
        dark: '#064e3b', // Verde Vet oscuro
        light: '#ffffff',
      },
    }).then(setQrDataUrl).catch(console.error);
  }, [mobileUrl]);

  const handleCopy = () => {
    navigator.clipboard.writeText(mobileUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in duration-200">
      <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full border border-emerald-100 overflow-hidden">
        {/* Header */}
        <div className="bg-gradient-to-r from-emerald-700 to-emerald-600 px-6 py-4 flex items-center justify-between text-white">
          <div className="flex items-center space-x-2">
            <QrCode className="w-6 h-6" />
            <h3 className="font-semibold text-lg">Conectar Asistente Móvil</h3>
          </div>
          <button 
            onClick={onClose}
            className="p-1 rounded-full hover:bg-white/20 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="p-6 text-center space-y-5">
          <div className="inline-flex items-center space-x-2 bg-emerald-50 text-emerald-800 text-xs font-medium px-3 py-1.5 rounded-full border border-emerald-200">
            <Wifi className="w-3.5 h-3.5 text-emerald-600" />
            <span>Misma red Wi-Fi que este PC</span>
          </div>

          <p className="text-sm text-slate-600">
            Apunta la cámara de tu celular hacia este código QR para abrir la app móvil en tiempo real:
          </p>

          {/* QR Container */}
          <div className="flex justify-center">
            <div className="p-3 bg-white border-2 border-emerald-500/30 rounded-2xl shadow-md inline-block">
              {qrDataUrl ? (
                <img src={qrDataUrl} alt="QR de conexión móvil" className="w-56 h-56 rounded-lg" />
              ) : (
                <div className="w-56 h-56 flex items-center justify-center text-slate-400">
                  Generando QR...
                </div>
              )}
            </div>
          </div>

          {/* Direct URL Box */}
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 text-left">
            <div className="text-xs text-slate-500 font-medium mb-1 flex items-center justify-between">
              <span className="flex items-center space-x-1">
                <Smartphone className="w-3.5 h-3.5" />
                <span>Enlace directo para el navegador del celular:</span>
              </span>
              <button 
                onClick={handleCopy}
                className="text-emerald-700 hover:text-emerald-800 flex items-center space-x-1"
              >
                {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copied ? 'Copiado' : 'Copiar'}</span>
              </button>
            </div>
            <div className="font-mono text-xs text-emerald-900 bg-white p-2 rounded border border-slate-200 break-all select-all">
              {mobileUrl}
            </div>
          </div>

          <div className="text-xs text-slate-400">
            Los datos se sincronizan al instante vía WebSockets con este PC sin salir a internet.
          </div>
        </div>

        {/* Footer */}
        <div className="bg-slate-50 px-6 py-3 border-t border-slate-100 flex justify-end">
          <button
            onClick={onClose}
            className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-sm font-medium transition-colors shadow-sm"
          >
            Entendido
          </button>
        </div>
      </div>
    </div>
  );
};
