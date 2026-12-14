# Project workflow and AI handoff notes

This project was developed through an iterative ChatGPT-assisted product workflow. This document records the work methods and decisions that are useful to continue the project; it does not claim that proprietary ChatGPT runtime instructions or hidden internal prompts are part of the repository.

## Work methods used

- **Requirements discovery:** clarify business scope, operating model, branch count, currencies, offline needs, website scope and financial-service workflows.
- **Product decomposition:** organize the system into POS, sales, inventory, purchases, customers, financial services, telecom/subscriptions, e-commerce, CMS, finance, reporting and settings.
- **UI/UX prototyping:** build a single-file interactive dashboard prototype with navigation, sample tables, modals, KPI cards and mobile-responsive layout.
- **Architecture modeling:** define client applications, backend domain modules, persistence, queues, storage and external provider boundaries.
- **UML modeling:** create component, domain class, POS/payment sequence and website-order sequence diagrams in PlantUML.
- **Implementation handoff:** distinguish prototype behavior from production requirements and provide Codex with repository-specific instructions, milestones and acceptance constraints.

## Decisions from the product brief

| Area | Decision |
|---|---|
| Branches | Single branch |
| Currencies | USD and LBP |
| POS | Offline-capable |
| Application | Custom architecture |
| Website | Modern storefront, controlled from admin |
| Store | Technology products and accessories |
| Financial services | Deposits/withdrawals, transfers, top-ups, remittance, bills, FX |
| Digital services | SIM cards and subscriptions |

## Important continuity note

The dashboard is a prototype. Sample totals, customers, products, statuses and provider operations must be treated as demonstration content only. Codex should verify every interaction and build the backend before describing any workflow as production-ready.
