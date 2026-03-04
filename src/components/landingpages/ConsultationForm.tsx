"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { MaskedInput, masks } from "@/components/ui/MaskedInput";
import toast from "react-hot-toast";

const consultationSchema = z.object({
  name: z.string().min(2, "Nome deve ter pelo menos 2 caracteres"),
  phone: z.string().min(10, "Telefone deve ter pelo menos 10 dígitos"),
  company: z.string().min(2, "Nome da empresa é obrigatório"),
  question: z.string().min(10, "Descreva sua dúvida jurídica"),
  honeypot: z.string().optional(),
  lgpdConsent: z.boolean().refine((val) => val === true, {
    message: "Você deve concordar com o tratamento dos seus dados pessoais",
  }),
});

type ConsultationFormData = z.infer<typeof consultationSchema>;

export default function ConsultationForm() {
  const [isSubmitting, setIsSubmitting] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors },
    reset,
  } = useForm<ConsultationFormData>({
    resolver: zodResolver(consultationSchema),
    defaultValues: { honeypot: "", lgpdConsent: false },
  });

  const onSubmit = async (formData: ConsultationFormData) => {
    // Honeypot check
    if (formData.honeypot && formData.honeypot.length > 0) {
      return; // Bot detected, silently fail
    }

    setIsSubmitting(true);

    try {
      const res = await fetch("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: formData.name,
          email: "", // Not required for consultation
          phone: formData.phone,
          subject: "Consulta Empresarial - Caxias do Sul",
          message: `Empresa: ${formData.company}\n\nDúvida Jurídica: ${formData.question}`,
          lgpdConsent: formData.lgpdConsent,
        }),
      });

      const json = (await res.json()) as
        | { success: true; message?: string }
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
          "Consulta enviada com sucesso! Entraremos em contato em até 24 horas.",
      );
      reset();
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : "Erro ao enviar consulta. Tente novamente.",
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="bg-white rounded-2xl shadow-xl p-6 md:p-8">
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
            <Input
              label="Nome Completo"
              id="name"
              required
              {...register("name")}
              className={errors.name ? "border-red-500" : ""}
              placeholder="Seu nome completo"
            />
            {errors.name && (
              <p className="text-red-600 text-sm mt-1">{errors.name.message}</p>
            )}
          </div>

          <div>
            <label
              htmlFor="phone"
              className="block text-sm font-medium text-gray-700 mb-1"
            >
              Telefone *
            </label>
            <MaskedInput
              id="phone"
              mask={masks.phone}
              {...register("phone")}
              className={errors.phone ? "border-red-500" : ""}
              placeholder="(54) 99999-9999"
            />
            {errors.phone && (
              <p className="text-red-600 text-sm mt-1">{errors.phone.message}</p>
            )}
          </div>
        </div>

        <div>
          <Input
            label="Empresa"
            id="company"
            required
            {...register("company")}
            className={errors.company ? "border-red-500" : ""}
            placeholder="Nome da sua empresa"
          />
          {errors.company && (
            <p className="text-red-600 text-sm mt-1">{errors.company.message}</p>
          )}
        </div>

        <div>
          <label
            htmlFor="question"
            className="block text-sm font-medium text-gray-700 mb-1"
          >
            Qual sua principal dúvida jurídica? *
          </label>
          <Textarea
            id="question"
            required
            {...register("question")}
            className={errors.question ? "border-red-500" : ""}
            placeholder="Descreva sua dúvida ou situação jurídica..."
            rows={5}
          />
          {errors.question && (
            <p className="text-red-600 text-sm mt-1">{errors.question.message}</p>
          )}
        </div>

        <div className="flex items-start">
          <input
            type="checkbox"
            id="lgpdConsent"
            {...register("lgpdConsent")}
            className="mt-1 mr-2 w-4 h-4"
          />
          <label htmlFor="lgpdConsent" className="text-sm text-gray-700">
            Concordo com o tratamento dos meus dados pessoais conforme a LGPD *
          </label>
        </div>
        {errors.lgpdConsent && (
          <p className="text-red-600 text-sm">{errors.lgpdConsent.message}</p>
        )}

        <button
          type="submit"
          disabled={isSubmitting}
          className="w-full bg-primary text-white px-8 py-4 rounded-lg text-lg font-bold hover:bg-primary-dark transition-all duration-200 shadow-lg hover:shadow-xl transform hover:-translate-y-1 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {isSubmitting ? "Enviando..." : "Quero falar com a advogada"}
        </button>
      </form>
    </div>
  );
}
