export interface FAQItem {
  question: string;
  answer: string;
  category?: string;
}

export const generalFAQs: FAQItem[] = [
  {
    question: "Como funciona a consulta inicial?",
    answer:
      "A consulta inicial tem duração de aproximadamente 30 minutos. Neste encontro, analisamos seu caso, esclarecemos suas dúvidas e apresentamos as melhores estratégias jurídicas para sua situação. Após a consulta, você receberá um orçamento detalhado dos serviços necessários.",
    category: "geral",
  },
  {
    question: "Quais são os valores dos serviços jurídicos?",
    answer:
      "Os valores variam conforme a complexidade do caso e os serviços necessários. O orçamento é apresentado após a análise inicial, e os honorários são combinados por escrito antes do início do trabalho, conforme a tabela de honorários da OAB/RS.",
    category: "geral",
  },
  {
    question: "Quanto tempo demora um processo jurídico?",
    answer:
      "O tempo de duração de um processo varia conforme a complexidade do caso e a área do direito. Processos trabalhistas podem durar de 6 meses a 2 anos, enquanto processos de família podem ser resolvidos em 3 a 12 meses. Fornecemos estimativas mais precisas durante a consulta inicial.",
    category: "geral",
  },
  {
    question: "Vocês atendem clientes de todo o Brasil?",
    answer:
      "Sim, atendemos clientes de todo o Brasil. Para casos que não requerem presença física, oferecemos atendimento online via videoconferência. Para processos que necessitam de deslocamento, avaliamos caso a caso e informamos sobre possíveis custos adicionais.",
    category: "geral",
  },
  {
    question: "Como posso agendar uma consulta jurídica?",
    answer:
      "Você pode agendar sua consulta através do formulário em nosso site, por WhatsApp, telefone ou e-mail. Respondemos em até 24 horas para confirmar o horário e o formato (presencial em Caxias do Sul ou online). O atendimento é de segunda a quinta, das 9h às 18h, e na sexta, das 9h às 17h.",
    category: "geral",
  },
  {
    question: "Qual é o prazo para entrar com uma ação judicial?",
    answer:
      "O prazo prescricional varia conforme o tipo de direito violado. No direito do trabalho, o prazo é de 2 anos após a rescisão do contrato. No direito civil, varia de 1 a 10 anos dependendo da natureza do direito. Por isso, vale buscar orientação assim que surgir a dúvida, para não perder o prazo.",
    category: "geral",
  },
  {
    question: "Como funciona o atendimento online?",
    answer:
      "O atendimento online é realizado por videoconferência, mantendo a mesma qualidade e sigilo profissional do atendimento presencial. Utilizamos plataformas seguras e criptografadas. Consulte nossa Política de Atendimento Virtual para mais detalhes.",
    category: "geral",
  },
  {
    question: "Vocês oferecem consultoria empresarial?",
    answer:
      "Sim, oferecemos consultoria jurídica empresarial para questões trabalhistas, contratuais, societárias e de compliance. Nossos serviços incluem análise de contratos, elaboração de políticas internas e assessoria em processos trabalhistas.",
    category: "geral",
  },
];

/** Seleção curta para a Home (as primeiras dúvidas de quem chega ao site). */
export const homeFAQs: FAQItem[] = [
  "Como funciona a consulta inicial?",
  "Como posso agendar uma consulta jurídica?",
  "Como funciona o atendimento online?",
  "Quais são os valores dos serviços jurídicos?",
  "Vocês atendem clientes de todo o Brasil?",
  "Qual é o prazo para entrar com uma ação judicial?",
].map((pergunta) => {
  const item = generalFAQs.find((f) => f.question === pergunta);
  if (!item) throw new Error(`FAQ da Home não encontrada: ${pergunta}`);
  return item;
});

export const trabalhoFAQs: FAQItem[] = [
  {
    question: "Posso processar meu ex-empregador mesmo depois de demitido?",
    answer:
      "Sim, você tem até 2 anos após a rescisão do contrato para ingressar com ação trabalhista. Durante este período, você pode buscar seus direitos trabalhistas, incluindo verbas rescisórias não pagas, horas extras, adicional noturno, FGTS e outros direitos.",
    category: "trabalho",
  },
  {
    question: "Como calcular minhas verbas rescisórias?",
    answer:
      "O cálculo das verbas rescisórias inclui salário, 13º salário proporcional, férias proporcionais, FGTS, multa de 40% sobre o FGTS (em caso de demissão sem justa causa) e aviso prévio. Oferecemos uma calculadora gratuita em nosso site e consultoria especializada para casos complexos.",
    category: "trabalho",
  },
  {
    question: "O que fazer em caso de assédio moral no trabalho?",
    answer:
      "Em caso de assédio moral, é importante documentar todas as situações, testemunhas e provas. Procure imediatamente um advogado. Você pode ter direito a indenização por danos morais, além de outras medidas protetivas. Não hesite em buscar ajuda jurídica.",
    category: "trabalho",
  },
  {
    question: "Posso processar por acidente de trabalho?",
    answer:
      "Sim, vítimas de acidente de trabalho têm direito a indenização por danos morais e materiais, além dos benefícios previdenciários. É importante buscar orientação jurídica para entender os seus direitos.",
    category: "trabalho",
  },
  {
    question: "Quais são os direitos do trabalhador em caso de demissão?",
    answer:
      "Em caso de demissão sem justa causa, o trabalhador tem direito a: saldo de salário, férias proporcionais, 13º salário proporcional, FGTS, multa de 40% sobre o FGTS, aviso prévio trabalhado ou indenizado, seguro-desemprego e saque do FGTS.",
    category: "trabalho",
  },
  {
    question: "Como funciona o adicional noturno?",
    answer:
      "O adicional noturno é pago para trabalhadores urbanos que laborem entre 22h e 5h, com acréscimo de 20% sobre a hora diurna. Para trabalhadores rurais, o período é das 20h às 4h. O adicional é calculado sobre o salário-hora base.",
    category: "trabalho",
  },
  {
    question: "Posso receber horas extras mesmo sendo PJ?",
    answer:
      "Sim, mesmo sendo Pessoa Jurídica, se houver vínculo empregatício real (subordinação, pessoalidade, não eventualidade e onerosidade), você tem direito a horas extras, férias, 13º salário e outros direitos trabalhistas.",
    category: "trabalho",
  },
  {
    question: "O que é assédio sexual no ambiente de trabalho?",
    answer:
      "Assédio sexual é qualquer conduta de natureza sexual não desejada, manifestada fisicamente, verbalmente ou por outros meios. A vítima tem direito a indenização por danos morais e materiais, além de medidas protetivas. É crime previsto na Lei 14.132/2021.",
    category: "trabalho",
  },
];

export const familiaFAQs: FAQItem[] = [
  {
    question: "Qual a diferença entre divórcio consensual e litigioso?",
    answer:
      "No divórcio consensual, o casal concorda sobre todos os aspectos (partilha de bens, guarda dos filhos, pensão alimentícia). No litigioso, há discordâncias que precisam ser resolvidas judicialmente. O consensual é mais rápido e econômico, enquanto o litigioso pode ser mais demorado.",
    category: "familia",
  },
  {
    question: "Como é calculada a pensão alimentícia?",
    answer:
      "A pensão alimentícia é calculada com base nas necessidades do alimentando e nas possibilidades do alimentante. Geralmente varia de 20% a 30% da renda do pagador, mas pode ser ajustada conforme as circunstâncias específicas de cada caso.",
    category: "familia",
  },
  {
    question: "Posso alterar a guarda dos meus filhos?",
    answer:
      "Sim, a guarda pode ser alterada quando há mudança significativa nas circunstâncias que justifiquem a modificação. É necessário comprovar que a alteração é do melhor interesse da criança ou adolescente.",
    category: "familia",
  },
  {
    question: "O que é união estável?",
    answer:
      "União estável é a relação entre duas pessoas que vivem juntas de forma pública, contínua e duradoura, com o objetivo de constituir família. Não há prazo mínimo, mas deve ser comprovada a convivência e a intenção de constituir família.",
    category: "familia",
  },
  {
    question: "Como funciona a partilha de bens no divórcio?",
    answer:
      "A partilha de bens depende do regime de casamento escolhido: comunhão universal, comunhão parcial ou separação de bens. Na comunhão parcial (mais comum), dividem-se apenas os bens adquiridos durante o casamento. Bens particulares permanecem com seus respectivos donos.",
    category: "familia",
  },
  {
    question: "Quando posso pedir a guarda compartilhada?",
    answer:
      "A guarda compartilhada é a regra geral e pode ser solicitada sempre que for do melhor interesse da criança. Ambos os pais compartilham responsabilidades e decisões sobre a vida do filho, mesmo com residências separadas.",
    category: "familia",
  },
  {
    question: "Posso alterar o valor da pensão alimentícia?",
    answer:
      "Sim, o valor da pensão pode ser alterado quando há mudança nas condições financeiras de quem paga ou nas necessidades de quem recebe. A alteração pode ser feita por acordo ou através de ação judicial.",
    category: "familia",
  },
  {
    question: "O que fazer em caso de alienação parental?",
    answer:
      "A alienação parental é crime previsto na Lei 12.318/2010. A vítima pode solicitar medidas protetivas, alteração de guarda e até suspensão da autoridade parental. É importante documentar todas as situações e buscar orientação jurídica.",
    category: "familia",
  },
];

export const criminalFAQs: FAQItem[] = [
  {
    question: "Quando devo contratar um advogado criminal?",
    answer:
      "Você deve contratar um advogado criminal imediatamente ao ser investigado, preso ou acusado de qualquer crime. Quanto antes buscar assistência jurídica, mais cedo é possível acompanhar o caso desde o início.",
    category: "penal",
  },
  {
    question: "O que é habeas corpus?",
    answer:
      "Habeas corpus é um remédio constitucional que visa proteger a liberdade de locomoção. Pode ser usado para evitar prisão, revogar prisão ilegal ou garantir o direito de ir e vir. É uma medida urgente e eficaz em casos de prisão indevida.",
    category: "penal",
  },
  {
    question: "O que fazer se fui preso em flagrante?",
    answer:
      "Se preso em flagrante, você tem direito a permanecer calado, ter um advogado presente nos interrogatórios e ser informado sobre seus direitos. É fundamental contatar um advogado criminalista imediatamente para garantir seus direitos.",
    category: "penal",
  },
  {
    question: "Como funciona o interrogatório policial?",
    answer:
      "No interrogatório policial, você tem direito a estar acompanhado por advogado, permanecer calado sobre questões que possam incriminá-lo e ter acesso ao termo de interrogatório. É recomendável ter assistência jurídica durante todo o procedimento.",
    category: "penal",
  },
];

export const civelFAQs: FAQItem[] = [
  {
    question: "Qual é o prazo para cobrar uma dívida?",
    answer:
      "O prazo prescricional varia conforme o tipo de dívida. Em geral, dívidas de cartão de crédito e empréstimos prescrevem em 5 anos, enquanto cheques prescrevem em 6 meses contados do vencimento. Analise cada caso com um advogado para não perder o prazo.",
    category: "civel",
  },
  {
    question: "Posso ser indenizado por danos morais?",
    answer:
      "Sim. Sempre que houver ofensa à honra, imagem ou integridade psicológica, é possível pleitear indenização por danos morais. É necessário comprovar o dano e o ato ilícito praticado pelo responsável, além do nexo causal entre eles.",
    category: "civel",
  },
  {
    question: "Como funciona a negativação indevida?",
    answer:
      "Se seu nome foi negativado de forma indevida, você tem direito à retirada imediata do registro e pode solicitar indenização. Guarde todos os comprovantes e procure orientação jurídica para ingressar com a ação cabível.",
    category: "civel",
  },
  {
    question: "Preciso de contrato por escrito?",
    answer:
      "O contrato escrito oferece segurança jurídica, define direitos e deveres das partes e facilita a prova em eventual processo. Mesmo em relações simples, recomenda-se formalizar por escrito para evitar conflitos futuros.",
    category: "civel",
  },
  {
    question: "Posso revisar um contrato?",
    answer:
      "Contratos podem ser revistos quando apresentarem cláusulas abusivas, desequilíbrio entre as partes ou mudança significativa das condições previstas. A revisão pode ocorrer por acordo extrajudicial ou por ação revisional na Justiça.",
    category: "civel",
  },
  {
    question: "Como proteger meu patrimônio em casos de litígio?",
    answer:
      "É possível adotar medidas preventivas como planejamento patrimonial, elaboração de contratos específicos e acordos extrajudiciais. Um advogado civil pode orientar sobre blindagem patrimonial lícita e estratégias para reduzir riscos.",
    category: "civel",
  },
];

export const previdenciarioFAQs: FAQItem[] = [
  {
    question: "Como conseguir aposentadoria por invalidez?",
    answer:
      "A aposentadoria por invalidez é concedida quando o segurado fica incapacitado permanentemente para o trabalho. É necessário cumprir carência, estar em dia com as contribuições e passar por perícia médica do INSS que comprove a incapacidade.",
    category: "previdenciario",
  },
  {
    question:
      "Qual a diferença entre auxílio-doença e aposentadoria por invalidez?",
    answer:
      "O auxílio-doença é temporário, para incapacidade temporária. A aposentadoria por invalidez é permanente, para incapacidade definitiva. Ambos requerem carência e perícia médica do INSS.",
    category: "previdenciario",
  },
  {
    question: "Posso pedir revisão de benefício negado pelo INSS?",
    answer:
      "Sim, é possível solicitar revisão administrativa ou ingressar com ação judicial contra decisões negativas do INSS. É importante ter documentos médicos e comprovantes de contribuições para fortalecer o pedido.",
    category: "previdenciario",
  },
  {
    question: "Como funciona o BPC/LOAS?",
    answer:
      "O Benefício de Prestação Continuada (BPC/LOAS) é pago a idosos com 65+ anos ou pessoas com deficiência, desde que comprovem renda familiar per capita inferior a 1/4 do salário mínimo. Não há carência, mas é necessário comprovar a condição socioeconômica.",
    category: "previdenciario",
  },
];

export const empresarialFAQs: FAQItem[] = [
  {
    question: "Como abrir uma empresa?",
    answer:
      "Para abrir uma empresa, é necessário escolher o tipo societário, elaborar contrato social ou estatuto, registrar na Junta Comercial, obter CNPJ, alvarás e licenças necessárias. Recomendamos assessoria jurídica para evitar problemas futuros.",
    category: "empresarial",
  },
  {
    question: "O que é compliance empresarial?",
    answer:
      "Compliance é o conjunto de normas e procedimentos que garantem o cumprimento de leis, regulamentos e políticas internas. Inclui códigos de conduta, treinamentos, auditorias e sistemas de controle para prevenir irregularidades.",
    category: "empresarial",
  },
  {
    question: "Como elaborar contratos empresariais?",
    answer:
      "Contratos empresariais devem ser claros, específicos e contemplar todas as cláusulas necessárias para proteger os interesses das partes. É fundamental incluir cláusulas sobre prazo, valores, responsabilidades, rescisão e resolução de conflitos.",
    category: "empresarial",
  },
  {
    question: "O que fazer em caso de problemas trabalhistas na empresa?",
    answer:
      "Em caso de problemas trabalhistas, é importante documentar todas as situações, cumprir a legislação trabalhista e buscar assessoria jurídica. A prevenção é sempre melhor que a correção, evitando multas e processos.",
    category: "empresarial",
  },
];

export const getAllFAQs = (): FAQItem[] => {
  return [
    ...generalFAQs,
    ...trabalhoFAQs,
    ...familiaFAQs,
    ...criminalFAQs,
    ...civelFAQs,
    ...previdenciarioFAQs,
    ...empresarialFAQs,
  ];
};

export const getFAQsByCategory = (category: string): FAQItem[] => {
  return getAllFAQs().filter((faq) => faq.category === category);
};
