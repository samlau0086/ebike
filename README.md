# Hanchi Electric Mobility — Astro Website Starter

A responsive English-first B2B website starter for Henan Hanchi Technology Group, with an initial Chinese landing page and an Astro i18n foundation for additional locales.

## Pages included

- `/` — English homepage
- `/products/` — product category overview
- `/products/electric-bicycles/`
- `/products/electric-two-wheelers/`
- `/products/motorcycles/`
- `/oem-odm/` — customization and cooperation capabilities
- `/about/` — company and group structure
- `/contact/` — full RFQ form
- `/zh/` — initial Chinese landing page

## Start locally

```bash
npm install
npm run dev
```

Build for production:

```bash
npm run build
npm run preview
```

## Git 版本管理

项目使用 npm，`package-lock.json` 应与 `package.json` 一并提交。源码、`public/` 静态资源和项目配置应保留在版本管理中。

根目录 `.gitignore` 排除 `node_modules/`、Astro 生成目录 `.astro/`、默认构建目录 `dist/`、日志、操作系统生成文件及本地 `.env` 配置；`.env.example` 和 `.env.*.example` 不受这些环境配置规则影响，便于共享不含真实凭证的配置示例。

## Before publishing

1. **Connect RFQ delivery.** Replace `https://formspree.io/f/YOUR_FORM_ID` in `src/components/RFQModal.astro` and `src/pages/contact.astro` with the client's actual Formspree endpoint, or connect a CRM/API endpoint. The forms are front-end ready but are not connected to a live inbox yet.
2. **Replace image placeholders.** Current image URLs are temporary remote stock-photo references. Replace with the client's approved factory, product, team and testing photographs. Do not treat these photos as Hanchi's actual products or facilities.
3. **Confirm OEM/ODM scope.** Current copy stays within the company profile's stated scope: model development, specification definition, prototyping, process validation, production, market adaptation and export coordination. Confirm any additional private-label, tooling, battery, motor, controller, certification or design services before claiming them.
4. **Confirm product catalogue.** Product detail pages are category templates. Add actual model names, specifications, downloadable catalogues, MOQ and lead-time details only after client approval.
5. **Review legal and privacy copy.** Add the client's privacy policy, cookie requirements and local-market disclosures.

## Typography and design

- Base body typography is 16px; smaller typography rules have been raised to 16px to respect the supplied minimum-size requirement.
- Visual direction: premium industrial / mobility B2B, dark forest green, warm neutral backgrounds, lime accent, large editorial headings, strong photography and clear RFQ CTAs.
- Layout is original and uses the LUYUAN website as a high-level reference for corporate navigation, product discovery and brand storytelling rather than copying its page assets or code.

## Localization

Astro i18n is configured with English as the default locale (unprefixed URLs) and Chinese as an initial locale. Add further locale codes in `astro.config.mjs`, then create corresponding localized routes and translation dictionaries. Keep RFQ field names and submission payload keys stable across languages.

## Company facts used in the copy

Based on the supplied 2026 company profile:
- Headquarters: Zhengzhou, Henan Province, China.
- Group entities: 3.
- In-house product lines: motorcycles and electric two-wheelers (2).
- Export categories: new and pre-owned vehicles, electric bicycles and motorcycles (3).
- Key export regions: Southeast Asia, Africa, Central Asia and the Middle East (4).
- Annual export value: RMB 180 million across all export categories, not e-bikes alone.
- Manufacturing entity handles motorcycle and electric two-wheeler R&D and production.
- Group capabilities described include model development, specification definition, prototyping, process validation, assembly, in-process checks, end-of-line tests, inspection/preparation and export coordination.

## Contact details from the company profile

- Email: hcjt@hanchiguoji.com
- Tel: +86 187 3783 3333
- Website: www.hanchiguoji.com
- Address: Dahua Intelligent Industrial Park, Zhengdong New District, Zhengzhou, Henan Province, China
