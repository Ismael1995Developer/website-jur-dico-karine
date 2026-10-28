"use client";

import React, { useState } from "react";
import { Button } from "./button";
import { ExclamationTriangleIcon } from "@heroicons/react/24/outline";

interface ConfirmDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  message: string;
  confirmText?: string;
  cancelText?: string;
  variant?: "danger" | "warning" | "info";
  loading?: boolean;
  /** Conteúdo extra abaixo da mensagem — ex.: o campo de motivo de uma ação
   * que exige justificativa. */
  children?: React.ReactNode;
  /** Trava o botão de confirmar (ex.: motivo ainda não preenchido). */
  confirmDisabled?: boolean;
}

export function ConfirmDialog({
  isOpen,
  onClose,
  onConfirm,
  title,
  message,
  confirmText = "Confirmar",
  cancelText = "Cancelar",
  variant = "danger",
  loading = false,
  children,
  confirmDisabled = false,
}: ConfirmDialogProps) {
  const titleId = React.useId();
  const messageId = React.useId();
  const cancelRef = React.useRef<HTMLButtonElement>(null);
  const latest = React.useRef({ onClose, loading });
  React.useEffect(() => {
    latest.current = { onClose, loading };
  });

  // Acessibilidade: ao abrir, foco em "Cancelar" (a opção segura); Esc fecha
  // (exceto durante o processamento).
  React.useEffect(() => {
    if (!isOpen) return;
    cancelRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !latest.current.loading) {
        latest.current.onClose();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [isOpen]);

  if (!isOpen) return null;

  const variantStyles = {
    danger: {
      icon: "text-red-600",
      iconBg: "bg-red-100",
      button: "danger" as const,
    },
    warning: {
      icon: "text-yellow-600",
      iconBg: "bg-yellow-100",
      button: "primary" as const,
    },
    info: {
      icon: "text-blue-600",
      iconBg: "bg-blue-100",
      button: "primary" as const,
    },
  };

  const styles = variantStyles[variant];

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto">
      <div className="flex items-end justify-center min-h-screen pt-4 px-4 pb-20 text-center sm:block sm:p-0">
        {/* Background overlay */}
        <div
          aria-hidden
          className="fixed inset-0 bg-gray-500 bg-opacity-75 transition-opacity"
          onClick={onClose}
        />

        {/* Center the modal */}
        <span className="hidden sm:inline-block sm:align-middle sm:h-screen">
          &#8203;
        </span>

        {/* Modal panel */}
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby={titleId}
          aria-describedby={messageId}
          className="inline-block align-bottom bg-white rounded-lg text-left overflow-hidden shadow-xl transform transition-all sm:my-8 sm:align-middle sm:max-w-lg sm:w-full"
        >
          <div className="bg-white px-4 pt-5 pb-4 sm:p-6 sm:pb-4">
            <div className="sm:flex sm:items-start">
              <div
                aria-hidden
                className={`mx-auto flex-shrink-0 flex items-center justify-center h-12 w-12 rounded-full ${styles.iconBg} sm:mx-0 sm:h-10 sm:w-10`}
              >
                <ExclamationTriangleIcon className={`h-6 w-6 ${styles.icon}`} />
              </div>
              <div className="mt-3 text-center sm:mt-0 sm:ml-4 sm:text-left">
                <h3
                  id={titleId}
                  className="text-lg leading-6 font-medium text-gray-900"
                >
                  {title}
                </h3>
                <div className="mt-2">
                  {/* Quebras de linha da mensagem viram linhas na tela. */}
                  <p
                    id={messageId}
                    className="text-sm text-gray-600 whitespace-pre-line"
                  >
                    {message}
                  </p>
                  {children}
                </div>
              </div>
            </div>
          </div>
          <div className="bg-gray-50 px-4 py-3 sm:px-6 sm:flex sm:flex-row-reverse">
            <Button
              variant={styles.button}
              onClick={onConfirm}
              loading={loading}
              disabled={loading || confirmDisabled}
              className="w-full sm:ml-3 sm:w-auto"
            >
              {confirmText}
            </Button>
            <Button
              ref={cancelRef}
              variant="secondary"
              onClick={onClose}
              disabled={loading}
              className="mt-3 w-full sm:mt-0 sm:w-auto"
            >
              {cancelText}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}

// Hook para usar o dialog de confirmação
export function useConfirmDialog() {
  const [isOpen, setIsOpen] = useState(false);
  const [config, setConfig] = useState<{
    title: string;
    message: string;
    onConfirm: () => void;
    confirmText?: string;
    cancelText?: string;
    variant?: "danger" | "warning" | "info";
  } | null>(null);
  const [loading, setLoading] = useState(false);

  const confirm = (options: {
    title: string;
    message: string;
    onConfirm: () => void | Promise<void>;
    confirmText?: string;
    cancelText?: string;
    variant?: "danger" | "warning" | "info";
  }) => {
    setConfig({
      ...options,
      onConfirm: async () => {
        try {
          setLoading(true);
          await options.onConfirm();
          setIsOpen(false);
        } catch (error) {
          console.error("Error in confirm action:", error);
        } finally {
          setLoading(false);
        }
      },
    });
    setIsOpen(true);
  };

  const close = () => {
    if (!loading) {
      setIsOpen(false);
      setConfig(null);
    }
  };

  const ConfirmDialogComponent = config ? (
    <ConfirmDialog
      isOpen={isOpen}
      onClose={close}
      onConfirm={config.onConfirm}
      title={config.title}
      message={config.message}
      confirmText={config.confirmText}
      cancelText={config.cancelText}
      variant={config.variant}
      loading={loading}
    />
  ) : null;

  return {
    confirm,
    ConfirmDialog: ConfirmDialogComponent,
  };
}
