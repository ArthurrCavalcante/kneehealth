# Relatório Acadêmico: KneeHealth

## 1. Motivação
A Síndrome da Dor Femoropatelar (SDFP) é uma das condições musculoesqueléticas mais comuns (Powers et al., 2012). Apesar disso, os aplicativos de fitness convencionais não possuem mecanismos de triagem de dor, adotando uma abordagem genérica que pode agravar inflamações articulares. O KneeHealth foi criado para preencher essa lacuna, atuando como um diário de reabilitação e prescrição conservadora adaptativa.

## 2. Trabalhos Relacionados
A maioria das plataformas (ex: Nike Training, Strava) foca em hipertrofia ou condicionamento. Softwares clínicos costumam ser de uso exclusivo dos fisioterapeutas (B2B). A proposta do KneeHealth aproxima a adaptação biomecânica do usuário final (B2C), através da integração em tempo real de modelos de linguagem de grande escala (LLMs).

## 3. Metodologia
O projeto foi desenvolvido em arquitetura cliente-servidor (React + Node.js).
Utilizamos **Prompt Engineering Estruturado**: a gravidade da dor autodeclarada (Pain Level 0-10) dita as restrições mecânicas injetadas no contexto do modelo Gemini 1.5 Flash.
Exemplo da árvore de decisão embutida no prompt do sistema:
- **Dor > 6**: Bloqueio de movimentos de flexão, limitando a prescrição a isometria leve (ex: *Wall Sit* restrito).
- **Dor < 3**: Permissão para progressão de carga e fortalecimento excêntrico.

## 4. Banco de Dados e Segurança
A infraestrutura em nuvem utiliza PostgreSQL via BaaS (Supabase). Para mitigar vulnerabilidades e proteger dados sensíveis de saúde, utilizamos Políticas de Segurança em Nível de Linha (RLS). Isso assegura que o cliente (Browser), mesmo em posse da *anon_key*, seja incapaz de realizar operações `SELECT` ou `INSERT` fora do domínio de seu próprio `auth.uid()`.

## 5. Próximos Passos (Validação Clínica)
O aplicativo enfatiza por meio de avisos (disclaimers) que não substitui o aconselhamento médico profissional. Como evolução para pesquisa validada, implementou-se um widget de "Feedback Piloto" no sistema, permitindo que a acurácia dos exercícios gerados pela IA seja classificada por especialistas (teste duplo-cego) no futuro.

## Referências
- Powers, C. M., Bolgla, L. A., Callaghan, M. J., Collins, N., & Sheehan, F. T. (2012). Patellofemoral pain: proximal, distal, and local factors, 2nd International Research Retreat. *Journal of orthopaedic & sports physical therapy*.
