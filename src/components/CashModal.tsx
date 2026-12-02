import type { ReactNode } from 'react';
import { Modal } from './Modal';

type Props = {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  footer?: ReactNode;
  footerLeft?: ReactNode;
};

export function CashModal({ open, onClose, title, children, footer, footerLeft }: Props) {
  return (
    <Modal open={open} onClose={onClose} title={title} size="md" layer="top" fullscreenMobile panelClassName="neo-cash-dialog"
      footer={(footer || footerLeft) && (
        <div className="neo-cash-modal-footer">
          {footerLeft && <div className="neo-cash-footer-print">{footerLeft}</div>}
          {footer && <div className="neo-mobile-actions neo-cash-footer-actions">{footer}</div>}
        </div>
      )}
    >
      {children}
    </Modal>
  );
}
