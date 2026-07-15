/// <reference types="vite/client" />

import type { PhoneControlApi } from '../shared/types';

declare global {
  interface Window {
    phoneControl: PhoneControlApi;
  }
}
