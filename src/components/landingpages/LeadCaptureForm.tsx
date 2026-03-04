"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { MaskedInput, masks } from "@/components/ui/MaskedInput";
import toast from "react-hot-toast";
import { CheckCircle2, Download } from "lucide-react";

const leadCaptureSchema = z.object({
  name: z.string().min(2, "Nome deve ter pelo menos 2 caracteres"),
  email: z.string().email("Email inválido"),
  whatsapp: z.string().min(10, "WhatsApp deve ter pelo menos 10 dígitos"),
  companyName: z.string().min(2, "Nome da empresa é obrigatório"),
  companyType: z.enum(["MEI", "Ltda", "Autônomo", "Outro"]),
  honeypot: z.string().optional(),
  lgpdConsent: z.boolean().refine((val) => val === true, {
    message: "Você deve concordar com o tratamento dos seus dados pessoais",
  }),
});

type LeadCaptureFormData = z.infer<typeof leadCaptureSchema>;

export default function LeadCaptureForm() {
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors },
    reset,
  } = useForm<LeadCaptureFormData>({
    resolver: zodResolver(leadCaptureSchema),
    defaultValues: { honeypot: "", lgpdConsent: false },
  });

  const onSubmit = async (formData: LeadCaptureFormData) => {
    // Honeypot check
    if (formData.honeypot && formData.honeypot.length > 0) {
      return; // Bot detected, silently fail
    }

    setIsSubmitting(true);

    try {
      const res = await fetch("/api/landingpages/lead-capture", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(formData),
      });

      const json = (await res.json()) as
        | { success: true; message?: string; downloadUrl?: string }
        | { success: false; message?: string; error?: string };

      if (!res.ok || !json.success) {
        const message =
          "message" in json && typeof json.message === "string"
            ? json.message
            : undefined;
        const apiError =
          "error" in json && typeof json.error === "string"
            ? json.error
            : undefined;
        throw new Error(message || apiError || "Falha no envio");
      }

      toast.success(
        json?.message ||
          "Cadastro realizado com sucesso! Você receberá o guia por email.",
      );
      setIsSuccess(true);
      reset();
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : "Erro ao enviar dados. Tente novamente.",
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  if (isSuccess) {
    return (
      <div className="bg-white/10 backdrop-blur-sm rounded-2xl p-8 text-center">
        <CheckCircle2 className="w-16 h-16 text-green-300 mx-auto mb-4" />
        <h3 className="text-2xl font-bold mb-4">Cadastro realizado com sucesso!</h3>
        <p className="text-lg text-neutral-light mb-6">
          Você receberá o guia "7 Erros Jurídicos que Pequenas Empresas Cometem em
          Caxias do Sul" por email em breve.
        </p>
        <button
          onClick={() => setIsSuccess(false)}
          className="text-white underline hover:text-neutral-light"
        >
          Fazer novo cadastro
        </button>
      </div>
    );
  }

  return (
    <div className="bg-primary-dark/95 backdrop-blur-sm rounded-2xl p-6 md:p-8 border-2 border-primary/50 shadow-2xl">
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
        {/* Honeypot */}
        <input
          type="text"
          tabIndex={-1}
          autoComplete="off"
          aria-hidden="true"
          style={{ display: "none" }}
          {...register("honeypot")}
        />

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label
              htmlFor="name"
              className="block text-sm font-medium text-white mb-1"
            >
              Nome Completo *
            </label>
            <input
              id="name"
              required
              {...register("name")}
              className={`w-full px-3 py-2 border rounded-lg shadow-sm placeholder-white/70 focus:outline-none focus:ring-2 focus:ring-white/50 transition-colors ${
                errors.name ? "border-red-500" : "border-white/30"
              } bg-white/20 text-white focus:bg-white/30 focus:border-white/50`}
              placeholder="Seu nome completo"
              style={{ color: "white" }}
            />
            {errors.name && (
              <p className="text-red-200 text-sm mt-1">{errors.name.message}</p>
            )}
          </div>

          <div>
            <label
              htmlFor="email"
              className="block text-sm font-medium text-white mb-1"
            >
              Email *
            </label>
            <input
              id="email"
              type="email"
              required
              {...register("email")}
              className={`w-full px-3 py-2 border rounded-lg shadow-sm placeholder-white/70 focus:outline-none focus:ring-2 focus:ring-white/50 transition-colors ${
                errors.email ? "border-red-500" : "border-white/30"
              } bg-white/20 text-white focus:bg-white/30 focus:border-white/50`}
              placeholder="seu@email.com"
              style={{ color: "white" }}
            />
            {errors.email && (
              <p className="text-red-200 text-sm mt-1">{errors.email.message}</p>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label
              htmlFor="whatsapp"
              className="block text-sm font-medium text-white mb-1"
            >
              WhatsApp *
            </label>
            <MaskedInput
              id="whatsapp"
              mask={masks.phone}
              label={undefined}
              {...register("whatsapp")}
              className={`w-full px-3 py-2 border rounded-lg shadow-sm placeholder-white/70 focus:outline-none focus:ring-2 focus:ring-white/50 transition-colors ${
                errors.whatsapp ? "border-red-500" : "border-white/30"
              } bg-white/20 text-white focus:bg-white/30 focus:border-white/50`}
              placeholder="(54) 99999-9999"
            />
            {errors.whatsapp && (
              <p className="text-red-200 text-sm mt-1">
                {errors.whatsapp.message}
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="companyName"
              className="block text-sm font-medium text-white mb-1"
            >
              Nome da Empresa *
            </label>
            <input
              id="companyName"
              required
              {...register("companyName")}
              className={`w-full px-3 py-2 border rounded-lg shadow-sm placeholder-white/70 focus:outline-none focus:ring-2 focus:ring-white/50 transition-colors ${
                errors.companyName ? "border-red-500" : "border-white/30"
              } bg-white/20 text-white focus:bg-white/30 focus:border-white/50`}
              placeholder="Nome da sua empresa"
              style={{ color: "white" }}
            />
            {errors.companyName && (
              <p className="text-red-200 text-sm mt-1">
                {errors.companyName.message}
              </p>
            )}
          </div>
        </div>

        <div>
          <label
            htmlFor="companyType"
            className="block text-sm font-medium text-white mb-1"
          >
            Tipo de Empresa *
          </label>
          <select
            id="companyType"
            {...register("companyType")}
            className={`w-full px-3 py-2 border rounded-lg shadow-sm focus:outline-none focus:ring-2 focus:ring-white/50 transition-colors ${
              errors.companyType ? "border-red-500" : "border-white/30"
            } bg-white/20 text-white focus:bg-white/30 focus:border-white/50`}
            style={{ color: "white" }}
          >
            <option value="" style={{ color: "#666", backgroundColor: "white" }}>
              Selecione...
            </option>
            <option value="MEI" style={{ color: "#000", backgroundColor: "white" }}>
              MEI
            </option>
            <option value="Ltda" style={{ color: "#000", backgroundColor: "white" }}>
              Ltda
            </option>
            <option value="Autônomo" style={{ color: "#000", backgroundColor: "white" }}>
              Autônomo
            </option>
            <option value="Outro" style={{ color: "#000", backgroundColor: "white" }}>
              Outro
            </option>
          </select>
            {errors.companyType && (
              <p className="text-red-200 text-sm mt-1">
                {errors.companyType.message || "Selecione o tipo de empresa"}
              </p>
            )}
        </div>

        <div className="flex items-start">
          <input
            type="checkbox"
            id="lgpdConsent"
            {...register("lgpdConsent")}
            className="mt-1 mr-2 w-4 h-4"
          />
          <label htmlFor="lgpdConsent" className="text-sm text-white">
            Concordo com o tratamento dos meus dados pessoais conforme a LGPD *
          </label>
        </div>
        {errors.lgpdConsent && (
          <p className="text-red-200 text-sm">{errors.lgpdConsent.message}</p>
        )}

        <button
          type="submit"
          disabled={isSubmitting}
          className="w-full bg-white text-primary-dark px-8 py-4 rounded-lg text-lg font-bold hover:bg-neutral-light transition-all duration-200 shadow-lg hover:shadow-xl transform hover:-translate-y-1 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
        >
          {isSubmitting ? (
            <>
              <svg
                className="animate-spin h-5 w-5"
                xmlns="http://www.w3.org/2000/svg"
                fill="none"
                viewBox="0 0 24 24"
              >
                <circle
                  className="opacity-25"
                  cx="12"
                  cy="12"
                  r="10"
                  stroke="currentColor"
                  strokeWidth="4"
                />
                <path
                  className="opacity-75"
                  fill="currentColor"
                  d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                />
              </svg>
              Enviando...
            </>
          ) : (
            <>
              <Download className="w-5 h-5" />
              👉 Quero receber o guia gratuito
            </>
          )}
        </button>
      </form>
    </div>
  );
}
