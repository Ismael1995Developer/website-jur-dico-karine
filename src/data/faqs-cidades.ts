export const faqsCidades = {
  "caxias-do-sul": [
    {
      question: "Como encontrar um advogado trabalhista em Caxias do Sul?",
      answer:
        "Para encontrar um advogado trabalhista em Caxias do Sul, verifique o registro na OAB/RS, experiência em Direito do Trabalho e avaliações de clientes. A Dra. Karine Paulino (OAB/RS 137.760) atua em Caxias do Sul com atuação em questões trabalhistas.",
    },
    {
      question: "Quanto custa um advogado trabalhista em Caxias do Sul?",
      answer:
        "Os honorários variam conforme a complexidade do caso. Muitos advogados trabalhistas trabalham com honorários de êxito, recebendo um percentual apenas se houver ganho na ação. Agende uma consulta para avaliar seu caso sem compromisso.",
    },
    {
      question:
        "Quais são os direitos trabalhistas mais comuns em Caxias do Sul?",
      answer:
        "Em Caxias do Sul, casos comuns incluem: rescisões contratuais, verbas rescisórias não pagas, horas extras, acidentes de trabalho, assédio moral e FGTS. A indústria metalúrgica e automotiva da região gera muitas demandas trabalhistas.",
    },
    {
      question: "Quanto tempo demora uma ação trabalhista em Caxias do Sul?",
      answer:
        "O prazo varia de 1 a 3 anos, dependendo da complexidade e da vara do trabalho. Caxias do Sul possui Vara do Trabalho local, o que facilita o andamento dos processos na região.",
    },
  ],
  "flores-da-cunha": [
    {
      question: "Tem advogado trabalhista em Flores da Cunha?",
      answer:
        "Sim, a Dra. Karine Paulino atende Flores da Cunha tanto presencialmente quanto online. Com registro OAB/RS 137.760, oferece consultoria especializada em Direito do Trabalho para trabalhadores e empresas da cidade.",
    },
    {
      question: "Como funciona o atendimento trabalhista em Flores da Cunha?",
      answer:
        "O atendimento pode ser presencial ou online via WhatsApp, videochamada ou e-mail. Isso facilita para quem mora em Flores da Cunha e região, permitindo consultas sem necessidade de deslocamento.",
    },
    {
      question:
        "Quais empresas de Flores da Cunha mais têm processos trabalhistas?",
      answer:
        "Flores da Cunha possui indústrias vitivinícolas e comércio diversificado. As principais demandas trabalhistas envolvem rescisões, horas extras e condições de trabalho no setor agrícola e industrial.",
    },
  ],
  "sao-marcos": [
    {
      question: "Advogado trabalhista atende em São Marcos?",
      answer:
        "Sim, a Dra. Karine Paulino atende São Marcos com atuação em Direito do Trabalho. Atendimento presencial e online, com OAB/RS 137.760. Agende sua consulta via WhatsApp.",
    },
    {
      question: "Quais os principais problemas trabalhistas em São Marcos?",
      answer:
        "Em São Marcos, casos comuns incluem rescisões contratuais, verbas não pagas, acidentes de trabalho e questões com FGTS. A economia local gera demandas específicas do setor comercial e de serviços.",
    },
    {
      question: "Como entrar com ação trabalhista em São Marcos?",
      answer:
        "Para iniciar uma ação trabalhista, agende uma consulta com advogado. Será feita análise do caso, reunião de documentos e entrada com a ação na Vara do Trabalho competente.",
    },
  ],
  "bento-goncalves": [
    {
      question: "Como encontrar advogado trabalhista em Bento Gonçalves?",
      answer:
        "A Dra. Karine Paulino (OAB/RS 137.760) atende Bento Gonçalves com atuação em Direito do Trabalho. Atendimento presencial e online para trabalhadores e empresas da capital do vinho.",
    },
    {
      question:
        "Quais os direitos dos trabalhadores da indústria vitivinícola?",
      answer:
        "Trabalhadores da indústria vitivinícola têm direitos como CTPS assinada, FGTS, 13º salário, férias, adicional de insalubridade quando aplicável e verbas rescisórias em caso de demissão.",
    },
    {
      question:
        "Quanto tempo para receber verbas trabalhistas em Bento Gonçalves?",
      answer:
        "Verbas rescisórias devem ser pagas em até 10 dias após a rescisão. Em caso de não pagamento, ação judicial pode levar de 1 a 3 anos, mas acordos extrajudiciais podem acelerar o recebimento.",
    },
  ],
  farroupilha: [
    {
      question: "Tem advogado trabalhista em Farroupilha?",
      answer:
        "Sim, a Dra. Karine Paulino atende Farroupilha com foco em Direito do Trabalho. Registro OAB/RS 137.760, atendimento presencial e online para toda a região.",
    },
    {
      question: "Quais empresas de Farroupilha têm mais ações trabalhistas?",
      answer:
        "Farroupilha possui forte indústria de vinhos e espumantes, além de metalúrgicas. As principais demandas envolvem rescisões, horas extras, acidentes de trabalho e verbas não pagas.",
    },
    {
      question: "Como funciona a rescisão de contrato em Farroupilha?",
      answer:
        "A rescisão deve seguir a CLT, com pagamento de saldo de salário, férias proporcionais, 13º proporcional, aviso prévio e FGTS quando aplicável. Prazo de 10 dias para pagamento das verbas rescisórias.",
    },
  ],
};

export function getFAQSchema(cidadeSlug: string) {
  const faqs = faqsCidades[cidadeSlug as keyof typeof faqsCidades] || [];

  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: faqs.map((faq) => ({
      "@type": "Question",
      name: faq.question,
      acceptedAnswer: {
        "@type": "Answer",
        text: faq.answer,
      },
    })),
  };
}
