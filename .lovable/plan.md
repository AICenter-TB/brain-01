# Plano: Página FAQ (Help Center) — Tarefas #FAQ01 a #FAQ12

## Análise geral

As 13 tarefas formam **uma única página** (`/faq`) tipo "Help Center", composta por 3 blocos:
1. **Hero + Search** (#FAQ01, #FAQ02)
2. **Category Cards** — 4 cards clicáveis (#FAQ03, #FAQ04, #FAQ05, #FAQ06)
3. **General Questions** — accordion em 2 colunas (#FAQ07 a #FAQ12)

Faz total sentido: hoje a plataforma BRAIN não tem central de ajuda, e o usuário precisa de autoatendimento. A estrutura proposta segue padrão consagrado (Intercom/Notion/Linear). Vou reutilizar 100% dos componentes Shadcn já existentes no projeto (`Accordion`, `Card`, `Input`, `Button`) — nada de dependência nova.

---

## Análise tarefa a tarefa

| # | Tarefa | Faz sentido? | Como implementar |
|---|--------|--------------|------------------|
| FAQ01 | Campo de busca | Sim, essencial | `<Input>` controlado, placeholder "Type your question", submit no Enter via `<form onSubmit>` |
| FAQ02 | Botão Search | Sim, complementar ao FAQ01 | `<Button type="submit">` ícone Search; campo vazio → mostra lista completa; filtro client-side por `includes()` (case-insensitive) em pergunta + resposta |
| FAQ03 | Card Support | Sim | Card com ícone LifeBuoy, título "Support", descrição "Get in touch with our team". Ação: abre modal de contato OU `mailto:` (a confirmar) |
| FAQ04 | Card "Get to know the BRAIN Platform" | Sim | Card categoria; clique faz scroll até a seção General Questions filtrada por categoria `platform` |
| FAQ05 | Card "How to create a project" | Sim | Mesma mecânica: filtra accordion pela categoria `creation` |
| FAQ06 | Card "Run your project" | Sim | Mesma mecânica: filtra por categoria `execution` |
| FAQ07 | Seção General Questions | Sim | Container `<section>` com título "General Questions" + grid de accordions |
| FAQ08 | Item accordion fechado | Sim | `AccordionItem` Shadcn — só título + ícone "+" |
| FAQ09 | Item accordion aberto | Sim | Estado expandido mostra resposta + ícone "−" |
| FAQ10 | Grid 2 colunas | Sim | `grid-cols-1 md:grid-cols-2 gap-4` (responsivo, 1 col em mobile dado viewport 574px do usuário) |
| FAQ11 | Ícone +/− | Sim | Substituir o `ChevronDown` padrão do Shadcn `AccordionTrigger` por `Plus`/`Minus` controlados via `data-state=open` |
| FAQ12 | Texto da resposta | Sim | `AccordionContent` com `whitespace-pre-line` para suportar multilinha; usar `<FormattedText />` se quisermos markdown (recomendado, já é padrão do projeto) |

**Observação sobre o "Mockup e documentação"**: vou seguir a estrutura padrão de Help Center (hero centralizado, cards em grid 2x2 ou 4x1, accordion em 2 colunas), respeitando a estética "Modern Tech" (Bento, glassmorphism sutil, dark/light).

---

## Arquivos a criar/alterar

**Criar:**
- `src/pages/FAQ.tsx` — página completa
- `src/components/faq/FAQSearch.tsx` — campo + botão (FAQ01, FAQ02)
- `src/components/faq/FAQCategoryCard.tsx` — card reutilizável (FAQ03–FAQ06)
- `src/components/faq/FAQAccordionItem.tsx` — item com ícone +/− (FAQ08, FAQ09, FAQ11, FAQ12)
- `src/data/faqContent.ts` — array tipado com perguntas/respostas/categorias (em inglês, conforme política)

**Alterar:**
- `src/App.tsx` — adicionar rota `/faq` protegida com `MainLayout`
- `src/components/AppSidebar.tsx` — adicionar item "Help Center" no menu (ícone `HelpCircle`)

---

## Detalhes técnicos

**Estrutura de dados (`faqContent.ts`):**
```ts
type FaqCategory = 'platform' | 'creation' | 'execution' | 'support';
type FaqItem = { id: string; category: FaqCategory; question: string; answer: string; };
```
Conteúdo inicial: 8–12 perguntas seed em inglês cobrindo as 3 categorias. Posso popular com perguntas reais a partir do que já existe na plataforma (criação de projetos, deliverables, Chat Brain, RBAC).

**Filtro combinado (search + categoria):**
Estado único `{ query: string, activeCategory: FaqCategory | null }`. `useMemo` filtra `faqContent` por ambos. Botões de categoria (FAQ04–FAQ06) viram toggle: clicar de novo limpa o filtro.

**Ícone +/− no Accordion (FAQ11):**
Customizar `AccordionTrigger` para esconder o `ChevronDown` default e adicionar:
```tsx
<Plus className="group-data-[state=open]:hidden" />
<Minus className="hidden group-data-[state=open]:block" />
```

**Tema dark/light:** usar tokens semânticos (`bg-card`, `text-foreground`, `border-border`, `hover:bg-accent`) — zero hex hardcoded.

**Idioma:** todo conteúdo em inglês (UI policy do projeto).

**Card Support (FAQ03):** preciso confirmar com você qual é a ação esperada — ver pergunta abaixo.

---

## Pergunta única antes de implementar

O card **Support (#FAQ03)** deve:
- (a) abrir um `mailto:` para um e-mail de suporte,
- (b) abrir um modal de formulário de contato,
- (c) redirecionar para o Chat Brain como canal de ajuda, ou
- (d) apenas ser placeholder por enquanto?

Se você não responder, sigo com **(d) placeholder + toast "Coming soon"** para não bloquear a entrega.

---

## Layout ASCII

```text
+-----------------------------------------------------+
|              How can we help you?                   |
|     [ Type your question...........] [ Search ]     |
+-----------------------------------------------------+
| [Support] [Platform] [Create Project] [Run Project] |
+-----------------------------------------------------+
| General Questions                                   |
| +---------------------+   +---------------------+   |
| | Q: ...           +  |   | Q: ...           +  |   |
| +---------------------+   +---------------------+   |
| +---------------------+   +---------------------+   |
| | Q: ...           −  |   | Q: ...           +  |   |
| |   A: answer text... |   |                     |   |
| +---------------------+   +---------------------+   |
+-----------------------------------------------------+
```

Ao aprovar, implemento tudo de uma vez (página + componentes + rota + sidebar + seed de conteúdo).
