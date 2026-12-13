import Redis from 'ioredis';

const CHANNEL = 'instant-lock';

type Listener = (instantLock: string) => void;

export default class InstantLockService {
  private redis: Redis;
  private subscriber: Redis | null = null;
  private listeners = new Map<string, Set<Listener>>();

  constructor(redis: Redis) {
    this.redis = redis;
  }

  start = async (): Promise<void> => {
    this.subscriber = this.redis.duplicate();

    this.subscriber.on('error', (e) => console.error('Instant lock subscriber error', e));
    this.subscriber.on('message', (_channel, message) => {
      try {
        const {txid, instantLock} = JSON.parse(message);
        this.listeners.get(txid)?.forEach(listener => listener(instantLock));
      } catch (e) {
        console.error('Invalid instant lock message', e);
      }
    });

    await this.subscriber.subscribe(CHANNEL);
  };

  stop = async (): Promise<void> => {
    await this.subscriber?.quit().catch(() => {});
  };

  subscribe = (txid: string, listener: Listener): (() => void) => {
    let listeners = this.listeners.get(txid);

    if (listeners == null) {
      listeners = new Set();
      this.listeners.set(txid, listeners);
    }

    listeners.add(listener);

    return () => {
      listeners.delete(listener);

      if (listeners.size === 0) {
        this.listeners.delete(txid);
      }
    };
  };
}
