// Servicio de WebSocket para sincronización bidireccional en tiempo real entre PC y Móvil
// Diseñado con prevención activa de fugas de memoria (listeners limpios y reconexión segura)
import { authStorage } from './api';
import { getServerApiOrigin } from '../utils/serverConnection';

type SocketEventHandler = (data: unknown) => void;

class SocketService {
  private ws: WebSocket | null = null;
  private listeners: Map<string, Set<SocketEventHandler>> = new Map();
  private reconnectTimer: number | null = null;
  private isConnected = false;
  private manualDisconnect = false;

  connect() {
    const token = authStorage.getToken();
    if (!token) {
      return;
    }
    this.manualDisconnect = false;

    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      return;
    }

    // Connect through Vite /ws proxy (works on localhost, LAN Wi-Fi, and external port-forwarding tunnels)
    const serverOrigin = getServerApiOrigin();
    const target = serverOrigin ? new URL(serverOrigin) : window.location;
    const protocol = target.protocol === 'https:' ? 'wss:' : 'ws:';
    const host = target.host || 'localhost:5173';
    const wsUrl = `${protocol}//${host}/ws?token=${encodeURIComponent(token)}`;

    try {
      this.ws = new WebSocket(wsUrl);

      this.ws.onopen = () => {
        this.isConnected = true;
        if (this.reconnectTimer) {
          clearTimeout(this.reconnectTimer);
          this.reconnectTimer = null;
        }
        this.emitLocal('CONNECTION_STATUS', { connected: true });
      };

      this.ws.onmessage = (event) => {
        try {
          const payload = JSON.parse(event.data);
          if (payload.event) {
            this.emitLocal(payload.event, payload.data);
          }
        } catch {
          // Ignore unparseable frames
        }
      };

      this.ws.onclose = (event) => {
        this.isConnected = false;
        this.emitLocal('CONNECTION_STATUS', { connected: false });
        if (event.code === 4001 || event.code === 4003) {
          // Token inválido o dispositivo revocado
          if (event.code === 4003) {
            authStorage.clearDeviceToken();
          }
          authStorage.clearToken();
          window.dispatchEvent(new CustomEvent('vet:unauthorized'));
          return;
        }
        if (!this.manualDisconnect) {
          this.scheduleReconnect();
        }
      };

      this.ws.onerror = () => {
        if (this.ws) {
          this.ws.close();
        }
      };
    } catch {
      this.scheduleReconnect();
    }
  }

  disconnect() {
    this.manualDisconnect = true;
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
    this.isConnected = false;
    this.emitLocal('CONNECTION_STATUS', { connected: false });
  }

  reconnectWithAuth() {
    this.disconnect();
    this.connect();
  }

  private scheduleReconnect() {
    if (this.reconnectTimer || this.manualDisconnect || !authStorage.getToken()) return;
    this.reconnectTimer = window.setTimeout(() => {
      this.reconnectTimer = null;
      this.connect();
    }, 3000);
  }

  // Subscribe to real-time events. Returns an unsubscribe function to prevent memory leaks!
  subscribe(event: string, handler: SocketEventHandler): () => void {
    if (!this.listeners.has(event)) {
      this.listeners.set(event, new Set());
    }
    const handlers = this.listeners.get(event)!;
    handlers.add(handler);

    // Return cleanup callback for useEffect
    return () => {
      handlers.delete(handler);
      if (handlers.size === 0) {
        this.listeners.delete(event);
      }
    };
  }

  private emitLocal(event: string, data: unknown) {
    const handlers = this.listeners.get(event);
    if (handlers) {
      handlers.forEach(h => {
        try {
          h(data);
        } catch (e) {
          console.error(`Error in WebSocket listener for ${event}:`, e);
        }
      });
    }
  }

  send(event: string, data: unknown = {}) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ event, data }));
    }
  }

  get connected(): boolean {
    return this.isConnected;
  }
}

export const socketService = new SocketService();
