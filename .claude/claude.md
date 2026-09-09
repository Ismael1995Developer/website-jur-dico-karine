Regras permanentes

Analise o código existente antes de criar código.
Reutilize componentes, services, schemas, hooks e helpers existentes.
Não crie arquitetura paralela.
Faça a menor alteração necessária.
Não refatore partes fora do escopo.
Não altere funcionalidades funcionando sem necessidade.
Não crie biblioteca/helper duplicado.
Não instalar dependências sem justificar.
Preserve compatibilidade com dados existentes.
Toda regra financeira crítica deve ser validada no backend.
Fluxos de gravação crítica devem considerar transação e idempotência.
Nunca confiar em valores enviados pelo frontend.
Verificar isolamento por tenant e permissões.
Executar lint, typecheck e testes aplicáveis.
Use Ollama deepseek-coder-v2 para busca, leitura, comparação e análise repetitiva.
Use o modelo principal para arquitetura, regra de negócio e decisões complexas.
sempre use o Makefile para subir no git hub