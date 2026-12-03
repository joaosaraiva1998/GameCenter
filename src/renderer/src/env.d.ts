/// <reference types="vite/client" />
import type { GameCenterApi } from '../../shared/types';

declare global {
  interface Window {
    gameCenter: GameCenterApi;
  }
}
