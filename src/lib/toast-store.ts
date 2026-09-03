import { create } from 'zustand';

export type ToastType = 'success' | 'error' | 'info';

interface ToastState {
  message: string | null;
  type: ToastType;
  visible: boolean;
  showToast: (message: string, type?: ToastType) => void;
  hideToast: () => void;
}

let timeoutId: any = null;

export const useToastStore = create<ToastState>((set) => ({
  message: null,
  type: 'info',
  visible: false,
  showToast: (message: string, type: ToastType = 'info') => {
    if (timeoutId) clearTimeout(timeoutId);
    set({ message, type, visible: true });
    timeoutId = setTimeout(() => {
      set({ visible: false });
    }, 3500);
  },
  hideToast: () => {
    if (timeoutId) clearTimeout(timeoutId);
    set({ visible: false });
  },
}));

export const toast = {
  success: (msg: string) => useToastStore.getState().showToast(msg, 'success'),
  error: (msg: string) => useToastStore.getState().showToast(msg, 'error'),
  info: (msg: string) => useToastStore.getState().showToast(msg, 'info'),
};
