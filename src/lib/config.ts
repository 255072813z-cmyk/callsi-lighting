// Public, build-time settings (NEXT_PUBLIC_* are inlined into the static site). See .env.example.
// Contact channels that the catalogue does not print (email, WhatsApp) stay hidden until they are set.
const env = (v: string | undefined) => (v && v.trim() ? v.trim() : undefined);

export const config = {
  siteUrl: (env(process.env.NEXT_PUBLIC_SITE_URL) ?? "http://localhost:3000").replace(/\/+$/, ""),
  email: env(process.env.NEXT_PUBLIC_CONTACT_EMAIL),
  whatsapp: env(process.env.NEXT_PUBLIC_WHATSAPP_NUMBER)?.replace(/[^\d]/g, ""),
  lead: {
    provider: (env(process.env.NEXT_PUBLIC_LEAD_PROVIDER) ?? "function") as "function" | "formspree" | "web3forms" | "none",
    endpoint: env(process.env.NEXT_PUBLIC_LEAD_ENDPOINT) ?? "/api/lead",
    formspreeId: env(process.env.NEXT_PUBLIC_FORMSPREE_ID),
    web3formsKey: env(process.env.NEXT_PUBLIC_WEB3FORMS_KEY),
  },
};

export const whatsappLink = (text: string) =>
  config.whatsapp ? `https://wa.me/${config.whatsapp}?text=${encodeURIComponent(text)}` : null;
