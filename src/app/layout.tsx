import { WaterDropletEffect } from "@/components/chat/water-droplet-effect";
import { ThemeProvider } from "@/components/theme-provider";
import type { Metadata, Viewport } from "next";
import {
  JetBrains_Mono,
  Noto_Sans_Arabic,
  Noto_Sans_Bengali,
  Noto_Sans_Devanagari,
  Noto_Sans_Gujarati,
  Noto_Sans_Kannada,
  Noto_Sans_Malayalam,
  Noto_Sans_Tamil,
  Noto_Sans_Telugu,
  Plus_Jakarta_Sans,
} from "next/font/google";
import "./globals.css";

const plusJakartaSans = Plus_Jakarta_Sans({
  variable: "--font-ui",
  subsets: ["latin"],
  display: "swap",
});

const jetBrainsMono = JetBrains_Mono({
  variable: "--font-code",
  subsets: ["latin"],
  display: "swap",
});

// Primary UI and code fonts load immediately; regional script fonts defer download
// via `preload: false` until characters in that script appear on screen.
const notoMalayalam = Noto_Sans_Malayalam({
  variable: "--font-ml",
  subsets: ["malayalam"],
  display: "swap",
  preload: false,
});

const notoDevanagari = Noto_Sans_Devanagari({
  variable: "--font-devanagari",
  subsets: ["devanagari"],
  display: "swap",
  preload: false,
});

const notoTamil = Noto_Sans_Tamil({
  variable: "--font-ta",
  subsets: ["tamil"],
  display: "swap",
  preload: false,
});

const notoKannada = Noto_Sans_Kannada({
  variable: "--font-kn",
  subsets: ["kannada"],
  display: "swap",
  preload: false,
});

const notoTelugu = Noto_Sans_Telugu({
  variable: "--font-te",
  subsets: ["telugu"],
  display: "swap",
  preload: false,
});

const notoBengali = Noto_Sans_Bengali({
  variable: "--font-bn",
  subsets: ["bengali"],
  display: "swap",
  preload: false,
});

const notoGujarati = Noto_Sans_Gujarati({
  variable: "--font-gu",
  subsets: ["gujarati"],
  display: "swap",
  preload: false,
});

const notoArabic = Noto_Sans_Arabic({
  variable: "--font-ar",
  subsets: ["arabic"],
  display: "swap",
  preload: false,
});

const fontVariablesClass = [
  plusJakartaSans.variable,
  jetBrainsMono.variable,
  notoMalayalam.variable,
  notoDevanagari.variable,
  notoTamil.variable,
  notoKannada.variable,
  notoTelugu.variable,
  notoBengali.variable,
  notoGujarati.variable,
  notoArabic.variable,
].join(" ");

// Hydrate saved language, auto-sound, and cached quota attributes synchronously
// before the browser paints the header so reload never flashes default pills/icons.
const PREPAINT_PREFS_SCRIPT = `(()=>{try{var r=document.documentElement;var l=localStorage.getItem("rag-chat-language");var lang=/^(auto|en|ml|hi|ta|kn|te|mr|bn|gu|ar|es|fr)$/.test(l||"")&&l?l:"auto";var s=localStorage.getItem("rag-chat-auto-sound");var sound=s==="0"||s==="1"?s:"1";r.dataset.chatLang=lang;r.dataset.chatSound=sound;r.lang=lang==="auto"?"en":lang;r.dir=lang==="ar"?"rtl":"ltr";var q=sessionStorage.getItem("rag-chat-quota-cache");if(q){var d=JSON.parse(q);var now=Date.now();if(d&&typeof d==="object"){if(typeof d.ttsBlockedUntil==="number"&&d.ttsBlockedUntil>now)r.dataset.ttsBlocked="1";else if(d.ttsUsingFallback)r.dataset.ttsFallback="1";if(typeof d.micBlockedUntil==="number"&&d.micBlockedUntil>now)r.dataset.micBlocked="1";}}}catch{}})();`;

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  // Shrink the layout viewport when a mobile virtual keyboard opens so the input bar stays visible.
  interactiveWidget: "resizes-content",
};

export const metadata: Metadata = {
  title: "Netra | Sreedhareeyam Ayurvedic Guide",
  description:
    "Netra is an educational multilingual RAG chatbot with voice support exploring Ayurvedic eye care and holistic treatments from sreedhareeyam.com. (Independent learning project — not directly affiliated with Sreedhareeyam).",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${fontVariablesClass} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col bg-background text-foreground">
        <script
          dangerouslySetInnerHTML={{ __html: PREPAINT_PREFS_SCRIPT }}
        />
        <ThemeProvider attribute="class" defaultTheme="system" enableSystem>
          {children}
          <WaterDropletEffect />
        </ThemeProvider>
      </body>
    </html>
  );
}
