/// <reference types="electron-vite/node" />
import type { Api } from './shared/api';

declare global {
  interface Window {
    filetwin: Api;
  }
}
