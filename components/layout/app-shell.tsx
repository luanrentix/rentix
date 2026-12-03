"use client";

import Link from "next/link";
import { CONFECTIONS_HOME, isBusinessRouteAllowed } from "@/services/business-navigation";
import Image from "next/image";
import { useCallback, useEffect, useMemo, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { AlertTriangle, Bell, Boxes, ChartNoAxesCombined, ChevronDown, Clock3, Command, ContactRound, Loader2, Maximize2, Package, RotateCcw, Search, ShoppingCart, Star, Store, Truck, Users, Wrench, X } from "lucide-react";
import AuthGuard from "@/components/auth/auth-guard";
import { useAuth } from "@/context/AuthContext";
import { changePasswordRequest } from "@/services/auth";
import { checkApiHealth } from "@/services/api";
import packageJson from "@/package.json";
import {
  getCompanyStorageItem,
  setCompanyStorageItem,
  removeCompanyStorageItem,
} from "@/services/company-storage";
import { getAppSettings, getAppRuntimeSettings, saveAppSettings } from "@/services/settings.service";
import {
  APP_SETTINGS_UPDATED_EVENT,
  getCachedCompanySettings,
  getCachedThemeSettings,
  getCachedUserSettings,
  publishAppSettingsUpdate,
  setCachedAppSettings,
} from "@/services/settings-cache";
import {
  type ThemeMode,
  type ThemeSettings,
  defaultThemeSettings,
  normalizeThemeMode,
  normalizeThemeSettings,
  readThemeSettingsFromStorage,
  saveThemeSettingsLocally,
  applyThemeToDom,
} from "@/services/theme-storage";
import {
  clearMinimizedModalState,
  dispatchCloseMinimizedModal,
  dispatchRestoreMinimizedModal,
  getMinimizedModalState,
  MINIMIZED_MODAL_CHANGE_EVENT,
  type MinimizedModalState,
} from "@/services/minimized-modal.service";
import { canAccessTool, canPerformAction } from "@/services/tool-permissions";
import {
  internalToolRoutes,
  systemOwnerToolRoutes,
  toolKeyByHref,
} from "@/services/app-routes";
import { getChamados } from "@/services/chamados.service";
import AgendaNotificationListener from "./agenda-notification-listener";
import { AdminImpersonateBanner } from "@/components/admin/modals/admin-impersonate-banner";
import WhatsNewModal from "@/components/modals/whats-new-modal";

type AppShellProps = {
  children: React.ReactNode;
};

type UserSettings = {
  name: string;
  email: string;
};

type PasswordSettings = {
  currentPassword: string;
  newPassword: string;
  confirmPassword: string;
};

type PixKeyType = "cpf" | "cnpj" | "email" | "phone" | "random";

type CompanySettings = {
  ramoAtividade: "OUTRO" | "CONFECCOES";
  companyName: string;
  tradeName: string;
  logo: string;
  document: string;
  stateRegistration: string;
  municipalRegistration: string;
  phone: string;
  email: string;
  pixKeyType: PixKeyType;
  pixKey: string;
  zipCode: string;
  address: string;
  number: string;
  neighborhood: string;
  city: string;
  state: string;
};

type ResetModuleKey =
  | "properties"
  | "people"
  | "contracts"
  | "accountsReceivable"
  | "accountsPayable"
  | "schedule";

type ResetOptions = Record<ResetModuleKey, boolean>;

type ResetModuleOption = {
  key: ResetModuleKey;
  label: string;
  description: string;
  icon: string;
  storageKeys: string[];
};

const menuLinkPrefetch = process.env.NODE_ENV === "production" ? null : false;
let loadedSettingsCompanyId: string | null = null;

const pixKeyTypeOptions: { label: string; value: PixKeyType }[] = [
  { label: "CPF", value: "cpf" },
  { label: "CNPJ", value: "cnpj" },
  { label: "E-mail", value: "email" },
  { label: "Telefone", value: "phone" },
  { label: "Chave aleatória", value: "random" },
];

const resetModuleOptions: ResetModuleOption[] = [
  {
    key: "properties",
    label: "Bens/Ativos",
    description: "Remove bens/ativos cadastrados e seus filtros locais.",
    icon: "🏢",
    storageKeys: [],
  },
  {
    key: "people",
    label: "Pessoas",
    description: "Remove pessoas, inquilinos e dados locais relacionados.",
    icon: "👥",
    storageKeys: [],
  },
  {
    key: "contracts",
    label: "Contratos",
    description: "Remove contratos e pendências de integração com cobranças.",
    icon: "📄",
    storageKeys: [],
  },
  {
    key: "accountsReceivable",
    label: "Contas a Receber",
    description: "Remove cobranças, parcelas, pagamentos recebidos e filtros financeiros.",
    icon: "📥",
    storageKeys: [
      "contrx_receivable_status_filter",
    ],
  },
  {
    key: "accountsPayable",
    label: "Contas a Pagar",
    description: "Remove contas a pagar e pagamentos registrados localmente.",
    icon: "📤",
    storageKeys: [
      "contrx_payable_status_filter",
    ],
  },
  {
    key: "schedule",
    label: "Agenda",
    description: "Remove compromissos, eventos e agendamentos locais.",
    icon: "📅",
    storageKeys: [],
  },
];

const defaultResetOptions: ResetOptions = {
  properties: false,
  people: false,
  contracts: false,
  accountsReceivable: false,
  accountsPayable: false,
  schedule: false,
};

const defaultUserSettings: UserSettings = {
  name: "Luan",
  email: "luan@contrx.com.br",
};

const defaultPasswordSettings: PasswordSettings = {
  currentPassword: "",
  newPassword: "",
  confirmPassword: "",
};

const defaultCompanySettings: CompanySettings = {
  ramoAtividade: "OUTRO",
  companyName: "",
  tradeName: "",
  logo: "",
  document: "",
  stateRegistration: "",
  municipalRegistration: "",
  phone: "",
  email: "",
  pixKeyType: "cpf",
  pixKey: "",
  zipCode: "",
  address: "",
  number: "",
  neighborhood: "",
  city: "",
  state: "",
};

function getInitialLetters(name: string) {
  const cleanName = name.trim();

  if (!cleanName) {
    return "L";
  }

  const nameParts = cleanName.split(" ").filter(Boolean);

  if (nameParts.length === 1) {
    return nameParts[0].charAt(0).toUpperCase();
  }

  return `${nameParts[0].charAt(0)}${nameParts[nameParts.length - 1].charAt(0)}`.toUpperCase();
}

function formatDocument(value: string) {
  const digits = value.replace(/\D/g, "").slice(0, 14);

  if (digits.length <= 11) {
    return digits
      .replace(/(\d{3})(\d)/, "$1.$2")
      .replace(/(\d{3})(\d)/, "$1.$2")
      .replace(/(\d{3})(\d{1,2})$/, "$1-$2");
  }

  return digits
    .replace(/^(\d{2})(\d)/, "$1.$2")
    .replace(/^(\d{2})\.(\d{3})(\d)/, "$1.$2.$3")
    .replace(/\.(\d{3})(\d)/, ".$1/$2")
    .replace(/(\d{4})(\d{1,2})$/, "$1-$2");
}

function formatPhone(value: string) {
  const digits = value.replace(/\D/g, "").slice(0, 11);

  if (digits.length <= 10) {
    return digits
      .replace(/(\d{2})(\d)/, "($1) $2")
      .replace(/(\d{4})(\d)/, "$1-$2");
  }

  return digits
    .replace(/(\d{2})(\d)/, "($1) $2")
    .replace(/(\d{5})(\d)/, "$1-$2");
}

function formatZipCode(value: string) {
  return value
    .replace(/\D/g, "")
    .slice(0, 8)
    .replace(/(\d{5})(\d)/, "$1-$2");
}

function formatPixKey(value: string, pixKeyType: PixKeyType) {
  if (pixKeyType === "cpf" || pixKeyType === "cnpj") {
    return formatDocument(value);
  }

  if (pixKeyType === "phone") {
    return formatPhone(value);
  }

  return value;
}

function getPixKeyPlaceholder(pixKeyType: PixKeyType) {
  const placeholders: Record<PixKeyType, string> = {
    cpf: "000.000.000-00",
    cnpj: "00.000.000/0000-00",
    email: "pix@empresa.com",
    phone: "(00) 00000-0000",
    random: "Chave aleatória Pix",
  };

  return placeholders[pixKeyType];
}

function formatTrialDate(value?: string | null) {
  if (!value) return "";

  return new Date(value).toLocaleDateString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

function getTrialDaysRemaining(user: { trialAccessEndsAt?: string | null; trialDaysRemaining?: number | null }) {
  if (!user.trialAccessEndsAt) return user.trialDaysRemaining ?? null;

  const remainingMilliseconds =
    new Date(user.trialAccessEndsAt).getTime() - new Date().getTime();

  return Math.ceil(remainingMilliseconds / 86_400_000);
}

function isSystemOwnerRole(role?: string | null) {
  return role === "SYSTEM_OWNER" || role === "DONO_SISTEMA";
}


function GlobalMinimizedModalDock() {
  const pathname = usePathname();
  const router = useRouter();
  const [modalState, setModalState] = useState<MinimizedModalState | null>(null);

  useEffect(() => {
    function syncMinimizedModalState() {
      setModalState(getMinimizedModalState());
    }

    syncMinimizedModalState();

    window.addEventListener("storage", syncMinimizedModalState);
    window.addEventListener(MINIMIZED_MODAL_CHANGE_EVENT, syncMinimizedModalState);

    return () => {
      window.removeEventListener("storage", syncMinimizedModalState);
      window.removeEventListener(MINIMIZED_MODAL_CHANGE_EVENT, syncMinimizedModalState);
    };
  }, []);

  if (!modalState || pathname === modalState.href) {
    return null;
  }

  function handleRestore() {
    if (!modalState) return;

    const targetHref = modalState.href || modalState.route || "/dashboard";
    if (pathname === targetHref) {
      dispatchRestoreMinimizedModal(modalState.tool);
      return;
    }

    router.push(targetHref);
  }

  function handleClose() {
    if (!modalState) return;

    dispatchCloseMinimizedModal(modalState.tool);
    clearMinimizedModalState(modalState.tool);
  }

  return (
    <div className="contrx-minimized-modal fixed bottom-6 right-6 z-50 w-[min(28rem,calc(100vw-2rem))] overflow-hidden rounded-3xl border-2 border-orange-300 bg-white shadow-2xl">
      <div className="h-2 bg-orange-500" />
      <div className="p-4">
        <div className="flex items-center justify-between gap-4">
          <div className="min-w-0">
            <div className="mb-2 flex items-center gap-2">
              <span className="rounded-full bg-orange-100 px-3 py-1 text-[0.68rem] font-black uppercase tracking-wide text-orange-700">
                Minimizado
              </span>
              <span className="h-2 w-2 rounded-full bg-orange-500 shadow-[0_0_0_4px_rgb(249_115_22/0.16)]" />
            </div>
            <p className="truncate text-base font-black text-slate-950">
              {modalState.title}
            </p>
            <p className="truncate text-sm font-semibold text-slate-500">
              {modalState.subtitle || "Cadastro em andamento"}
            </p>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={handleRestore}
              className="flex h-12 w-12 items-center justify-center rounded-2xl bg-orange-500 text-white shadow-lg shadow-orange-200 transition hover:bg-orange-600"
              title="Restaurar modal"
              aria-label="Restaurar modal"
            >
              <Maximize2 className="h-5 w-5" />
            </button>

            <button
              type="button"
              onClick={handleClose}
              className="flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-600 transition hover:bg-slate-200"
              title="Fechar modal"
              aria-label="Fechar modal"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function CommercialAccessBlockedPanel({
  status,
  trialEndsAtLabel,
}: {
  status?: string;
  trialEndsAtLabel: string;
}) {
  const title =
    status === "SUSPENDED"
      ? "Acesso suspenso"
      : status === "CANCELED"
        ? "Acesso cancelado"
        : "Período de acesso encerrado";

  const description =
    status === "SUSPENDED"
      ? "Esta empresa está suspensa no controle comercial do Contrx."
      : status === "CANCELED"
        ? "Esta empresa está cancelada no controle comercial do Contrx."
        : `O teste profissional desta empresa foi encerrado${
            trialEndsAtLabel ? ` em ${trialEndsAtLabel}` : ""
          }.`;

  return (
    <section className="mx-auto flex min-h-[60vh] max-w-3xl items-center justify-center">
      <div className="w-full rounded-[24px] border border-orange-100 bg-white p-6 text-center shadow-sm">
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-orange-50 text-orange-700 ring-1 ring-orange-100">
          <AlertTriangle className="h-8 w-8" />
        </div>
        <h1 className="mt-5 text-2xl font-black text-slate-950">{title}</h1>
        <p className="mx-auto mt-3 max-w-xl text-sm font-semibold leading-6 text-slate-500">
          {description} Entre em contato para ativar, prorrogar ou regularizar o
          acesso.
        </p>
        <div className="mt-6 flex flex-col justify-center gap-3 sm:flex-row">
          <a
            href="https://wa.me/"
            target="_blank"
            rel="noreferrer"
            className="inline-flex h-12 items-center justify-center rounded-2xl bg-[#ff4b00] px-5 text-sm font-black text-white transition hover:bg-[#e94400]"
          >
            Falar no WhatsApp
          </a>
          <Link
            href="/configuracoes"
            prefetch={menuLinkPrefetch}
            className="inline-flex h-12 items-center justify-center rounded-2xl bg-slate-100 px-5 text-sm font-black text-slate-800 transition hover:bg-slate-200"
          >
            Ver configurações
          </Link>
        </div>
      </div>
    </section>
  );
}
export default function AppShell({ children }: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, logout } = useAuth();
  const companyId = user?.companyId;
  const [settingsCompanyId, setSettingsCompanyId] = useState<string | null>(null);
  const [settingsError, setSettingsError] = useState(false);
  const settingsReady = Boolean(companyId && settingsCompanyId === companyId);
  const [isUserMenuOpen, setIsUserMenuOpen] = useState(false);
  const [isSidebarExpanded, setIsSidebarExpanded] = useState(false);
  const [isSidebarLocked, setIsSidebarLocked] = useState(() => {
    if (typeof window === "undefined") {
      return false;
    }

    return false;
  });
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [activeSettingsTab, setActiveSettingsTab] = useState<"user" | "company">("company");
  const [userSettings, setUserSettings] = useState<UserSettings>(defaultUserSettings);
  const [companySettings, setCompanySettings] = useState<CompanySettings>(defaultCompanySettings);
  const [themeSettings, setThemeSettings] = useState<ThemeSettings>(() => {
    if (typeof window !== "undefined") {
      const cached = getCachedThemeSettings();
      if (cached) {
        return normalizeThemeSettings(cached as Partial<ThemeSettings>);
      }
      return readThemeSettingsFromStorage();
    }
    return defaultThemeSettings;
  });
  const [passwordSettings, setPasswordSettings] = useState<PasswordSettings>(defaultPasswordSettings);
  const [successMessage, setSuccessMessage] = useState("");
  const [settingsErrorMessage, setSettingsErrorMessage] = useState("");
  const [isSettingsSaving, setIsSettingsSaving] = useState(false);
  const [passwordError, setPasswordError] = useState("");
  const [isResetModalOpen, setIsResetModalOpen] = useState(false);
  const [resetOptions, setResetOptions] = useState<ResetOptions>(defaultResetOptions);
  const [resetConfirmationText, setResetConfirmationText] = useState("");
  const [resetError, setResetError] = useState("");

  const [isApiOnline, setIsApiOnline] = useState(true);
  const [isQuickSearchOpen, setIsQuickSearchOpen] = useState(false);
  const [quickSearchQuery, setQuickSearchQuery] = useState("");
  const [favoriteHrefs, setFavoriteHrefs] = useState<string[]>([]);
  const [isWhatsNewOpen, setIsWhatsNewOpen] = useState(false);
  const [isStockMenuExpanded, setIsStockMenuExpanded] = useState(false);
  const [isSalesMenuExpanded, setIsSalesMenuExpanded] = useState(false);

  useEffect(() => {
    if (pathname === "/estoque") {
      setIsStockMenuExpanded(true);
    }
    if (pathname === "/vendas") {
      setIsSalesMenuExpanded(true);
    }
  }, [pathname]);

  useEffect(() => {
    if (!user?.id) return;
    const currentVersion = packageJson.version;
    const storageKey = `contrx_seen_version_${user.id}`;
    try {
      const seenVersion = localStorage.getItem(storageKey);
      if (seenVersion !== currentVersion) {
        const timer = setTimeout(() => {
          setIsWhatsNewOpen(true);
        }, 1200);
        return () => clearTimeout(timer);
      }
    } catch {
      // Ignora erro de acesso ao localStorage
    }
  }, [user?.id]);

  const handleCloseWhatsNew = useCallback(() => {
    setIsWhatsNewOpen(false);
    if (user?.id) {
      try {
        localStorage.setItem(`contrx_seen_version_${user.id}`, packageJson.version);
      } catch {
        // Ignora erro de acesso ao localStorage
      }
    }
  }, [user?.id]);

  useEffect(() => {
    let active = true;
    async function verifyHealth() {
      const online = await checkApiHealth();
      if (active) {
        setIsApiOnline(online);
      }
    }
    verifyHealth();
    const interval = setInterval(verifyHealth, 20000);
    return () => {
      active = false;
      clearInterval(interval);
    };
  }, []);

  const lockedUserEmail = user ? (user.email || "") : userSettings.email;
  const companyDisplayName =
    companySettings.tradeName || companySettings.companyName || "Empresa não cadastrada";
  const companyLogoFallbackText = getInitialLetters(
    companySettings.tradeName || companySettings.companyName || userSettings.name,
  );
  const visibleMenuItems = useMemo(
    () => {
      if (!settingsReady) return [];
      const confectioneryOnly = companySettings.ramoAtividade === "CONFECCOES";
      const allowedMenuItems = internalToolRoutes.filter((item) =>
        (!confectioneryOnly || [CONFECTIONS_HOME, "/vendas", "/estoque"].includes(item.href)) &&
        (confectioneryOnly || ![CONFECTIONS_HOME, "/vendas", "/estoque"].includes(item.href)) &&
        canAccessTool(user?.role, user?.permissions, toolKeyByHref[item.href]),
      );

      return !confectioneryOnly && isSystemOwnerRole(user?.role)
        ? [...allowedMenuItems, ...systemOwnerToolRoutes]
        : allowedMenuItems;
    },
    [settingsReady, companySettings.ramoAtividade, user?.permissions, user?.role],
  );

  const favoriteItems = useMemo(
    () => visibleMenuItems.filter((item) => favoriteHrefs.includes(item.href)),
    [favoriteHrefs, visibleMenuItems],
  );

  useEffect(() => {
    const raw = getCompanyStorageItem(
      companyId,
      "contrx_sidebar_favorites",
      "contrx_sidebar_favorites",
    );
    if (raw) {
      try {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          setFavoriteHrefs(parsed);
          return;
        }
      } catch {
        // ignora erro de parse
      }
    }
    setFavoriteHrefs([]);
  }, [companyId]);

  const saveFavorites = useCallback(
    (newFavorites: string[]) => {
      setFavoriteHrefs(newFavorites);
      setCompanyStorageItem(
        companyId,
        "contrx_sidebar_favorites",
        JSON.stringify(newFavorites),
      );
    },
    [companyId],
  );

  const toggleFavorite = useCallback(
    (href: string) => {
      setFavoriteHrefs((prev) => {
        const next = prev.includes(href)
          ? prev.filter((h) => h !== href)
          : [...prev, href];
        setCompanyStorageItem(
          companyId,
          "contrx_sidebar_favorites",
          JSON.stringify(next),
        );
        return next;
      });
    },
    [companyId],
  );

  const resetFavoritesToDefault = useCallback(() => {
    saveFavorites([]);
  }, [saveFavorites]);


  const isSystemOwner = isSystemOwnerRole(user?.role);
  const [unreadSupportCount, setUnreadSupportCount] = useState(0);

  useEffect(() => {
    if (typeof window === "undefined" || !user) return;

    async function checkSupportNotifications() {
      try {
        const supportTickets = await getChamados();
        if (Array.isArray(supportTickets)) {
          const unread = isSystemOwner
            ? supportTickets.filter((t) => t.status === "ABERTO").length
            : supportTickets.filter((t) => t.status === "RESPONDIDO").length;
          setUnreadSupportCount(unread);
        }
      } catch (err) {
        const errorMsg = err instanceof Error ? err.message : String(err);
        if (
          errorMsg.includes("Nao foi possivel conectar a API") ||
          errorMsg.includes("Banco de dados indisponivel")
        ) {
          console.warn("Suporte offline: O servidor ou banco de dados está inacessível.");
        } else {
          console.error("Erro ao checar notificações de suporte:", err);
        }
      }
    }

    void checkSupportNotifications();
    const interval = setInterval(checkSupportNotifications, 30000);
    return () => clearInterval(interval);
  }, [isSystemOwner, user]);

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setIsQuickSearchOpen((prev) => !prev);
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  useEffect(() => {
    let activeModal: HTMLElement | null = null;
    let activeHeader: HTMLElement | null = null;
    let startX = 0;
    let startY = 0;
    let initialLeft = 0;
    let initialTop = 0;

    function handleMouseDown(e: MouseEvent) {
      const target = e.target as HTMLElement;
      if (!target) return;

      // Check if clicking inside interactive controls
      if (target.closest("button, input, select, textarea, a, label, [role='button']")) return;

      // Find top modal dialog container
      const modalContainer = target.closest<HTMLElement>(
        "div[class*='fixed'][class*='z-50'] > div[class*='rounded'], div[class*='fixed'][class*='z-40'] > div[class*='rounded']"
      );

      if (!modalContainer) return;

      // Header is the first child div of modal
      const header = modalContainer.firstElementChild as HTMLElement;
      if (!header || !header.contains(target)) return;

      activeModal = modalContainer;
      activeHeader = header;
      startX = e.clientX;
      startY = e.clientY;

      const rect = modalContainer.getBoundingClientRect();
      initialLeft = rect.left;
      initialTop = rect.top;

      // Set fixed positioning explicitly so transform doesn't interfere
      modalContainer.style.position = "fixed";
      modalContainer.style.left = `${initialLeft}px`;
      modalContainer.style.top = `${initialTop}px`;
      modalContainer.style.margin = "0";

      document.addEventListener("mousemove", handleMouseMove);
      document.addEventListener("mouseup", handleMouseUp);
    }

    function handleMouseMove(e: MouseEvent) {
      if (!activeModal) return;
      const dx = e.clientX - startX;
      const dy = e.clientY - startY;

      activeModal.style.left = `${initialLeft + dx}px`;
      activeModal.style.top = `${initialTop + dy}px`;
    }

    function handleMouseUp() {
      activeModal = null;
      activeHeader = null;
      document.removeEventListener("mousemove", handleMouseMove);
      document.removeEventListener("mouseup", handleMouseUp);
    }

    document.addEventListener("mousedown", handleMouseDown);
    return () => {
      document.removeEventListener("mousedown", handleMouseDown);
      document.removeEventListener("mousemove", handleMouseMove);
      document.removeEventListener("mouseup", handleMouseUp);
    };
  }, []);

  const businessRouteAllowed = isBusinessRouteAllowed(pathname, companySettings.ramoAtividade);
  const currentToolAllowed = !toolKeyByHref[pathname] || canAccessTool(user?.role, user?.permissions, toolKeyByHref[pathname]);
  useEffect(() => {
    if (!settingsReady || !user) return;
    if (pathname === "/inicio" || !businessRouteAllowed || !currentToolAllowed) {
      const destination = visibleMenuItems[0]?.href || "/inicio";
      if (pathname !== destination) router.replace(destination);
    }
  }, [settingsReady, user, pathname, businessRouteAllowed, currentToolAllowed, router, visibleMenuItems]);

  const loadSettingsFromLocalStorage = useCallback(() => {
    const storedUserSettings = getCompanyStorageItem(
      companyId,
      "contrx_user_settings",
      "contrx_user_settings",
    );

    if (storedUserSettings) {
      setUserSettings({
        ...defaultUserSettings,
        ...JSON.parse(storedUserSettings),
        email: user?.email || defaultUserSettings.email,
      });
    }

    setThemeSettings(readThemeSettingsFromStorage(companyId));
  }, [companyId, user?.email]);

  const loadSettings = useCallback(async (currentCompanyId: string) => {
    const settingsIdentity = `${currentCompanyId}:${user?.id}:${canPerformAction(user, "settings", "view")}`;
    setUserSettings({ name: user?.name || "", email: user?.email || "" });
    const cachedUserSettings = getCachedUserSettings();
    const cachedCompanySettings = getCachedCompanySettings(currentCompanyId);
    const cachedThemeSettings = getCachedThemeSettings();

    if (
      loadedSettingsCompanyId === settingsIdentity &&
      (cachedUserSettings || cachedCompanySettings || cachedThemeSettings)
    ) {
      if (cachedUserSettings) {
        setUserSettings({
          ...defaultUserSettings,
          ...cachedUserSettings,
          name: user?.name || defaultUserSettings.name,
          email: user?.email || defaultUserSettings.email,
        } as UserSettings);
      }

      if (cachedCompanySettings) {
        const normalizedCachedCompanySettings = cachedCompanySettings as Record<string, unknown>;
        setCompanySettings({
          ...defaultCompanySettings,
          ...normalizedCachedCompanySettings,
          logo: String(
            normalizedCachedCompanySettings.logo ||
              normalizedCachedCompanySettings.logoUrl ||
              normalizedCachedCompanySettings.logoBase64 ||
              normalizedCachedCompanySettings.companyLogo ||
              "",
          ),
        } as CompanySettings);
      }

      if (cachedThemeSettings) {
        const nextTheme = normalizeThemeSettings(
          cachedThemeSettings as Partial<ThemeSettings>,
        );
        setThemeSettings(nextTheme);
        saveThemeSettingsLocally(nextTheme, currentCompanyId);
      }

      return;
    }

    try {
      const settings = canPerformAction(user, "settings", "view")
        ? await getAppSettings(currentCompanyId)
        : await getAppRuntimeSettings(currentCompanyId);
      setCachedAppSettings(settings);
      loadedSettingsCompanyId = settingsIdentity;
      setCompanyStorageItem(currentCompanyId, "contrx_business_mode", settings.companySettings?.ramoAtividade === "CONFECCOES" ? "CONFECCOES" : "OUTRO");

      setUserSettings({
        ...defaultUserSettings,
        ...(settings.userSettings || {}),
        name: user?.name || defaultUserSettings.name,
        email: user?.email || defaultUserSettings.email,
      } as UserSettings);
      const storedCompanySettings = (settings.companySettings || {}) as Record<string, unknown>;
      setCompanySettings({
        ...defaultCompanySettings,
        ...storedCompanySettings,
        logo: String(
          storedCompanySettings.logo ||
            storedCompanySettings.logoUrl ||
            storedCompanySettings.logoBase64 ||
            storedCompanySettings.companyLogo ||
            "",
        ),
      } as CompanySettings);
      const nextTheme = normalizeThemeSettings(
        settings.themeSettings as Partial<ThemeSettings> | undefined,
      );
      setThemeSettings(nextTheme);
      saveThemeSettingsLocally(nextTheme, currentCompanyId);
    } catch {
      console.warn("Settings API unavailable. Local cached settings were loaded.");

      if (cachedCompanySettings) {
        if (cachedUserSettings) {
          setUserSettings({
            ...defaultUserSettings,
            ...cachedUserSettings,
            name: user?.name || defaultUserSettings.name,
            email: user?.email || defaultUserSettings.email,
          } as UserSettings);
        }

        if (cachedCompanySettings) {
          const normalizedCachedCompanySettings = cachedCompanySettings as Record<string, unknown>;
          setCompanySettings({
            ...defaultCompanySettings,
            ...normalizedCachedCompanySettings,
            logo: String(
              normalizedCachedCompanySettings.logo ||
                normalizedCachedCompanySettings.logoUrl ||
                normalizedCachedCompanySettings.logoBase64 ||
                normalizedCachedCompanySettings.companyLogo ||
                "",
            ),
          } as CompanySettings);
        }

        if (cachedThemeSettings) {
          const nextTheme = normalizeThemeSettings(
            cachedThemeSettings as Partial<ThemeSettings>,
          );
          setThemeSettings(nextTheme);
          saveThemeSettingsLocally(nextTheme, currentCompanyId);
        }

        return;
      }

      const savedMode = getCompanyStorageItem(currentCompanyId, "contrx_business_mode");
      setCompanySettings({
        ...defaultCompanySettings,
        ramoAtividade: savedMode === "CONFECCOES" ? "CONFECCOES" : "OUTRO",
      });
      loadSettingsFromLocalStorage();
    }
  }, [loadSettingsFromLocalStorage, user]);

  useEffect(() => {
    if (!companyId) {
      loadSettingsFromLocalStorage();
      return;
    }

    let active = true;
    setSettingsError(false);
    // As preferências não podem bloquear o conteúdo da aplicação. Enquanto a
    // API responde, libera uma configuração segura e a atualiza em seguida.
    const savedMode = getCompanyStorageItem(companyId, "contrx_business_mode");
    setCompanySettings((current) => ({
      ...defaultCompanySettings,
      ...current,
      ramoAtividade: savedMode === "CONFECCOES" ? "CONFECCOES" : "OUTRO",
    }));
    setSettingsCompanyId(companyId);
    void loadSettings(companyId).then(() => {
      if (active) setSettingsCompanyId(companyId);
    }).catch(() => { if (active) setSettingsError(true); });
    return () => { active = false; };
  }, [companyId, loadSettings, loadSettingsFromLocalStorage]);

  useEffect(() => {
    function handleSettingsUpdate(event: Event) {
      const settings = (event as CustomEvent<{
        companyId?: string;
        companySettings?: Record<string, unknown>;
        themeSettings?: Partial<ThemeSettings>;
        userSettings?: Partial<UserSettings>;
      }>).detail;

      if (!settings || (settings.companyId && settings.companyId !== companyId)) return;

      if (settings.companySettings) {
        const nextCompanySettings = settings.companySettings;
        setCompanySettings({
          ...defaultCompanySettings,
          ...nextCompanySettings,
          logo: String(
            nextCompanySettings.logo ||
              nextCompanySettings.logoUrl ||
              nextCompanySettings.logoBase64 ||
              nextCompanySettings.companyLogo ||
              "",
          ),
        } as CompanySettings);
        setCompanyStorageItem(
          companyId,
          "contrx_business_mode",
          nextCompanySettings.ramoAtividade === "CONFECCOES"
            ? "CONFECCOES"
            : "OUTRO",
        );
      }

      if (settings.themeSettings) {
        setThemeSettings(normalizeThemeSettings(settings.themeSettings));
      }

      if (settings.userSettings) {
        setUserSettings((current) => ({ ...current, ...settings.userSettings }));
      }

      if (companyId) setSettingsCompanyId(companyId);
    }

    window.addEventListener(APP_SETTINGS_UPDATED_EVENT, handleSettingsUpdate);
    return () => window.removeEventListener(APP_SETTINGS_UPDATED_EVENT, handleSettingsUpdate);
  }, [companyId]);

  useEffect(() => {
    const scopedSidebarLock = getCompanyStorageItem(
      companyId,
      "contrx_sidebar_locked",
      "contrx_sidebar_locked",
    );

    setIsSidebarLocked(scopedSidebarLock === "true");
  }, [companyId]);

  useEffect(() => {
    setIsSidebarExpanded(isSidebarLocked);
  }, [isSidebarLocked]);

  useEffect(() => {
    applyThemeToDom(themeSettings);
  }, [themeSettings.mode, themeSettings.accent]);

  useEffect(() => {
    function syncThemeFromStorage() {
      const storedTheme = readThemeSettingsFromStorage(companyId);

      setThemeSettings((currentTheme) =>
        currentTheme.mode === storedTheme.mode && currentTheme.accent === storedTheme.accent
          ? currentTheme
          : storedTheme
      );
    }

    window.addEventListener("storage", syncThemeFromStorage);
    window.addEventListener("contrx-theme-change", syncThemeFromStorage);

    return () => {
      window.removeEventListener("storage", syncThemeFromStorage);
      window.removeEventListener("contrx-theme-change", syncThemeFromStorage);
    };
  }, [companyId]);

  function isActiveRoute(href: string) {
    return pathname === href || pathname.startsWith(`${href}/`);
  }

  function handleLogout() {
    setIsUserMenuOpen(false);
    logout();
  }

  function handleCloseMobileSidebar() {
    setIsMobileSidebarOpen(false);
  }

  function handleCloseSettings() {
    setIsSettingsOpen(false);
    setSuccessMessage("");
    setSettingsErrorMessage("");
    setPasswordError("");
    setIsSettingsSaving(false);
    setPasswordSettings(defaultPasswordSettings);
    handleCloseResetModal();
  }

  function handleOpenResetModal() {
    if (!isSystemOwner) {
      return;
    }

    setResetOptions(defaultResetOptions);
    setResetConfirmationText("");
    setResetError("");
    setIsResetModalOpen(true);
  }

  function handleCloseResetModal() {
    setIsResetModalOpen(false);
    setResetOptions(defaultResetOptions);
    setResetConfirmationText("");
    setResetError("");
  }

  function handleToggleResetOption(key: ResetModuleKey) {
    setResetError("");
    setResetOptions((currentOptions) => ({
      ...currentOptions,
      [key]: !currentOptions[key],
    }));
  }

  function handleConfirmResetData() {
    if (!isSystemOwner) {
      setResetError("Acesso restrito ao dono do sistema.");
      return;
    }

    const selectedModules = resetModuleOptions.filter(
      (option) => resetOptions[option.key]
    );

    if (selectedModules.length === 0) {
      setResetError("Selecione pelo menos um módulo para limpar.");
      return;
    }

    if (resetConfirmationText.trim().toUpperCase() !== "CONFIRMAR") {
      setResetError('Digite "CONFIRMAR" para liberar a limpeza dos dados selecionados.');
      return;
    }

    selectedModules.forEach((moduleOption) => {
      moduleOption.storageKeys.forEach((storageKey) => {
        removeCompanyStorageItem(companyId, storageKey);
      });
    });

    handleCloseResetModal();
    window.location.reload();
  }

  function validatePasswordChange() {
    setPasswordError("");
    setSettingsErrorMessage("");

    const hasAnyPasswordField =
      passwordSettings.currentPassword ||
      passwordSettings.newPassword ||
      passwordSettings.confirmPassword;

    if (!hasAnyPasswordField) {
      return true;
    }

    if (!passwordSettings.currentPassword) {
      setPasswordError("Informe a senha atual.");
      return false;
    }

    if (!passwordSettings.newPassword) {
      setPasswordError("Informe a nova senha.");
      return false;
    }

    if (passwordSettings.newPassword !== passwordSettings.confirmPassword) {
      setPasswordError("A confirmação de senha não confere.");
      return false;
    }

    return true;
  }

  async function handleSaveSettings() {
    if (isSettingsSaving) return;

    setPasswordError("");
    setSettingsErrorMessage("");
    setSuccessMessage("");

    if (!validatePasswordChange()) {
      setActiveSettingsTab("user");
      return;
    }

    if (!companyId) {
      setSettingsErrorMessage("Empresa do usuário não encontrada. Faça login novamente.");
      return;
    }

    setIsSettingsSaving(true);

    try {
      if (passwordSettings.newPassword) {
        await changePasswordRequest({
          currentPassword: passwordSettings.currentPassword,
          newPassword: passwordSettings.newPassword,
        });
      }

      const immutableUserSettings = {
        ...userSettings,
        email: lockedUserEmail,
      };

      await saveAppSettings({
        companyId,
        userSettings: immutableUserSettings,
        companySettings,
        themeSettings,
      });
    } catch (error) {
      setActiveSettingsTab("user");
      const message =
        error instanceof Error
          ? error.message
          : "Não foi possível salvar as configurações.";

      setPasswordError(message);
      setSettingsErrorMessage(message);
      return;
    } finally {
      setIsSettingsSaving(false);
    }

    setCompanyStorageItem(
      companyId,
      "contrx_user_settings",
      JSON.stringify({
        ...userSettings,
        email: lockedUserEmail,
      }),
    );
    saveThemeSettingsLocally(themeSettings, companyId);
    publishAppSettingsUpdate({
      userSettings: {
        ...userSettings,
        email: lockedUserEmail,
      },
      companySettings,
      themeSettings,
    });

    if (passwordSettings.newPassword) {
      setCompanyStorageItem(companyId, "contrx_user_password_updated", "true");
      setPasswordSettings(defaultPasswordSettings);
    }

    setSuccessMessage(
      passwordSettings.newPassword
        ? "Senha alterada e configurações salvas com sucesso."
        : "Configurações salvas com sucesso.",
    );

    window.setTimeout(() => {
      setSuccessMessage("");
    }, 2500);
  }

  const isSidebarOpen = isSidebarExpanded || isSidebarLocked;
  const trialDaysRemaining = user ? getTrialDaysRemaining(user) : null;
  const trialEndsAtLabel = formatTrialDate(user?.trialAccessEndsAt);
  const isTrialExpired =
    user?.subscriptionStatus === "TRIAL" &&
    trialDaysRemaining !== null &&
    trialDaysRemaining < 0;
  const isCommercialAccessBlocked =
    !isSystemOwner &&
    (isTrialExpired ||
      user?.subscriptionStatus === "EXPIRED" ||
      user?.subscriptionStatus === "SUSPENDED" ||
      user?.subscriptionStatus === "CANCELED");
  const shellThemeClass =
    themeSettings.mode === "black"
      ? "bg-slate-950 text-slate-100"
    : themeSettings.mode === "graphite"
        ? "bg-[#07111f] text-slate-100"
        : "bg-[#f8fafc] text-slate-900";
  const darkSurfaceClass =
    themeSettings.mode === "black"
      ? "border-slate-700 bg-slate-900 shadow-black/40"
      : "border-[#24405f] bg-[#0d1b2e] shadow-black/30";
  const darkInsetSurfaceClass =
    themeSettings.mode === "black"
      ? "border border-slate-700 bg-slate-800"
      : "border border-[#24405f] bg-[#07111f]";
  const darkMenuItemClass =
    themeSettings.mode === "black"
      ? "text-slate-200 hover:bg-slate-800 hover:text-orange-400"
      : "text-[#b6c6dc] hover:bg-[#162a44] hover:text-orange-300";
  const darkMobileNavClass =
    themeSettings.mode === "black"
      ? "border-slate-800 bg-slate-950/95"
      : "border-[#24405f] bg-[#07111f]/95";
  const darkMobileItemClass =
    themeSettings.mode === "black"
      ? "bg-slate-900 text-slate-300 hover:bg-slate-800 hover:text-orange-300"
      : "bg-[#0d1b2e] text-[#b6c6dc] hover:bg-[#162a44] hover:text-orange-300";
  return (
    <AuthGuard>
      <div
        data-contrx-theme={themeSettings.mode}
        className={`min-h-screen lg:flex ${shellThemeClass}`}
      >
        {isMobileSidebarOpen && (
          <button
            type="button"
            aria-label="Fechar menu"
            onClick={handleCloseMobileSidebar}
            className="fixed inset-0 z-40 bg-slate-950/50 backdrop-blur-sm lg:hidden"
          />
        )}

        <aside
          onMouseEnter={() => {
            if (!isSidebarLocked) setIsSidebarExpanded(true);
          }}
          onMouseLeave={() => {
            if (!isSidebarLocked) setIsSidebarExpanded(false);
          }}
          className={`fixed left-0 top-0 z-50 hidden h-dvh max-w-[86vw] flex-col overflow-hidden border-r border-orange-100 bg-white transition-[width,transform] duration-300 ease-in-out print:hidden lg:z-30 lg:flex lg:h-screen lg:max-w-none ${
            isSidebarOpen ? "lg:w-72" : "lg:w-20"
          } ${
            isMobileSidebarOpen
              ? "w-72 translate-x-0"
              : "w-72 -translate-x-full lg:translate-x-0"
          }`}
        >
          <div className="border-b border-orange-100 px-4 py-5">
            <div className="flex items-center justify-between gap-3 lg:justify-center">
              <Link
                href={companySettings.ramoAtividade === "CONFECCOES" ? CONFECTIONS_HOME : "/dashboard"}
                prefetch={menuLinkPrefetch}
                onClick={handleCloseMobileSidebar}
                className="flex min-w-0 flex-1 items-center justify-center transition hover:opacity-90"
              >
                {companySettings.logo ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={companySettings.logo}
                    alt={`Logo ${companyDisplayName}`}
                    className={`object-contain transition-all duration-300 ${isSidebarOpen ? "h-[4.5rem] w-52 lg:h-20 lg:w-56" : "h-11 w-14 lg:h-11 lg:w-14"}`}
                  />
                ) : (
                  <Image
                    src={isSidebarOpen ? "/contrx-logo-horizontal.png" : "/contrx-symbol.png"}
                    alt="Contrx"
                    width={2250}
                    height={880}
                    className={`object-contain transition-all duration-300 ease-in-out ${isSidebarOpen ? "h-[4.5rem] w-52 lg:h-20 lg:w-56" : "h-11 w-14 lg:h-11 lg:w-14"}`}
                  />
                )}
              </Link>
              <button
                type="button"
                onClick={handleCloseMobileSidebar}
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-slate-100 text-lg font-black text-slate-600 transition hover:bg-red-50 hover:text-red-600 lg:hidden"
                aria-label="Fechar menu"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
          </div>

          <nav
            className="flex-1 space-y-4 overflow-y-auto overflow-x-hidden px-2 py-3 lg:py-4"
          >
            {favoriteItems.length > 0 && (
              <div className="space-y-1">
                <div
                  className={`flex items-center justify-between px-3 pt-2 pb-1 text-[10px] font-black uppercase tracking-wider text-amber-500 transition-all duration-300 ${
                    isSidebarOpen ? "opacity-100 max-h-8" : "opacity-0 max-h-0 overflow-hidden"
                  }`}
                >
                  <span className="flex items-center gap-1.5">
                    <Star className="h-3 w-3 fill-amber-400 text-amber-500" />
                    Favoritos
                  </span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      resetFavoritesToDefault();
                    }}
                    title="Restaurar padrão (limpar favoritos)"
                    className="text-[9px] lowercase font-semibold text-slate-400 hover:text-red-500 hover:underline transition"
                  >
                    limpar
                  </button>
                </div>

                {favoriteItems.map((item) => {
                  const isActive = isActiveRoute(item.href);

                  return (
                    <div key={`fav-${item.href}`} className="relative group/fav">
                      <Link
                        href={item.href}
                        data-menu-item={item.href}
                        prefetch={menuLinkPrefetch}
                        title={!isSidebarOpen ? `⭐ ${item.label} (Favorito)` : undefined}
                        onClick={handleCloseMobileSidebar}
                        className={`group flex items-center overflow-hidden rounded-2xl px-3 py-2.5 text-sm font-bold transition-colors duration-200 ${
                          isActive
                            ? "bg-orange-500 text-white shadow-md shadow-orange-100"
                            : "text-slate-600 hover:bg-orange-50 hover:text-orange-600"
                        }`}
                      >
                        <span
                          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl transition-colors duration-200 ${
                            isActive
                              ? "bg-white/20"
                              : "bg-slate-100 group-hover:bg-orange-100"
                          }`}
                        >
                          {item.icon}
                        </span>

                        <span
                          className={`ml-3 flex-1 whitespace-nowrap transition-all duration-300 ease-in-out ${
                            isSidebarOpen
                              ? "max-w-48 translate-x-0 opacity-100"
                              : "max-w-0 -translate-x-2 overflow-hidden opacity-0"
                          }`}
                        >
                          {item.label}
                        </span>

                        {isSidebarOpen && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.preventDefault();
                              e.stopPropagation();
                              toggleFavorite(item.href);
                            }}
                            title="Remover dos favoritos"
                            className={`ml-auto flex h-6 w-6 shrink-0 items-center justify-center rounded-lg transition ${
                              isActive
                                ? "text-white/80 hover:bg-white/20 hover:text-white"
                                : "text-amber-400 hover:bg-orange-100/50 hover:text-amber-500"
                            }`}
                          >
                            <Star
                              className={`h-3.5 w-3.5 ${
                                isActive
                                  ? "fill-white/80 text-white"
                                  : "fill-amber-400 text-amber-500"
                              }`}
                            />
                          </button>
                        )}
                      </Link>
                    </div>
                  );
                })}

                <div className="mx-2 my-2 border-t border-slate-100 dark:border-slate-800" />
              </div>
            )}

            {["PRINCIPAL", "OPERACIONAL", "FINANCEIRO"].map((sectionKey) => {
              const sectionItems = visibleMenuItems.filter(
                (item) => item.category === sectionKey || (!item.category && sectionKey === "PRINCIPAL")
              );
              if (sectionItems.length === 0) return null;

              return (
                <div key={sectionKey} className="space-y-1">
                  <div
                    className={`px-3 pt-2 pb-1 text-[10px] font-black uppercase tracking-wider text-slate-400 transition-all duration-300 ${
                      isSidebarOpen ? "opacity-100 max-h-8" : "opacity-0 max-h-0 overflow-hidden"
                    }`}
                  >
                    {sectionKey}
                  </div>
                  {sectionItems.map((item) => {
                    const isActive = isActiveRoute(item.href);
                    const isSalesReportRoute = item.href === "/vendas" && pathname === "/vendas" && searchParams.get("view") === "RELATORIOS";
                    const isFav = favoriteHrefs.includes(item.href);

                    if (item.href === "/estoque" && companySettings.ramoAtividade === "CONFECCOES") {
                      const activeStockView = searchParams.get("view");
                      return (
                        <div key={item.href} className="space-y-1">
                          <div className="relative group/navitem">
                            <details
                            className="group/stock"
                            open={isStockMenuExpanded}
                            onToggle={(event) => setIsStockMenuExpanded(event.currentTarget.open)}
                          >
                            <summary
                              title={!isSidebarOpen ? item.label : undefined}
                              className={`group flex cursor-pointer list-none items-center overflow-hidden rounded-2xl px-3 py-2.5 text-sm font-bold transition-colors duration-200 ${
                                isActive
                                  ? "bg-orange-500 text-white shadow-md shadow-orange-100"
                                  : "text-slate-600 hover:bg-orange-50 hover:text-orange-600"
                              }`}
                            >
                              <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl transition-colors duration-200 ${isActive ? "bg-white/20" : "bg-slate-100 group-hover:bg-orange-100"}`}>
                                <Boxes className="h-4 w-4" />
                              </span>
                              <span className={`ml-3 flex-1 whitespace-nowrap transition-all duration-300 ease-in-out ${isSidebarOpen ? "max-w-48 translate-x-0 opacity-100" : "max-w-0 -translate-x-2 overflow-hidden opacity-0"}`}>
                                {item.label}
                              </span>
                              {isSidebarOpen && <ChevronDown className="h-4 w-4 shrink-0 transition-transform group-open/stock:rotate-180" />}
                            </summary>
                            {isSidebarOpen && (
                              <div className="ml-4 mt-1 space-y-1 border-l border-slate-200 pl-3">
                                <Link href="/estoque?view=COMPRAS" onClick={handleCloseMobileSidebar} className={`flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold transition ${activeStockView === "COMPRAS" ? "bg-orange-50 text-orange-600" : "text-slate-500 hover:bg-orange-50 hover:text-orange-600"}`}><Package className="h-3.5 w-3.5" />Compras</Link>
                                <Link href="/estoque?view=AJUSTE" onClick={handleCloseMobileSidebar} className={`flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold transition ${activeStockView === "AJUSTE" ? "bg-orange-50 text-orange-600" : "text-slate-500 hover:bg-orange-50 hover:text-orange-600"}`}><Wrench className="h-3.5 w-3.5" />Ajuste de Estoque</Link>
                              </div>
                            )}
                            </details>
                          </div>
                          <div className="relative group/navitem">
                            <Link
                              href="/vendas?view=RELATORIOS"
                              data-menu-item="/vendas?view=RELATORIOS"
                              prefetch={menuLinkPrefetch}
                              title={!isSidebarOpen ? "Relatórios" : undefined}
                              onClick={handleCloseMobileSidebar}
                              className={`group flex items-center overflow-hidden rounded-2xl px-3 py-2.5 text-sm font-bold transition-colors duration-200 ${
                                pathname === "/vendas" && searchParams.get("view") === "RELATORIOS"
                                  ? "bg-orange-500 text-white shadow-md shadow-orange-100"
                                  : "text-slate-600 hover:bg-orange-50 hover:text-orange-600"
                              }`}
                            >
                              <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl transition-colors duration-200 ${pathname === "/vendas" && searchParams.get("view") === "RELATORIOS" ? "bg-white/20" : "bg-slate-100 group-hover:bg-orange-100"}`}>
                                <ChartNoAxesCombined className="h-4 w-4" />
                              </span>
                              <span className={`ml-3 flex-1 whitespace-nowrap transition-all duration-300 ease-in-out ${isSidebarOpen ? "max-w-48 translate-x-0 opacity-100" : "max-w-0 -translate-x-2 overflow-hidden opacity-0"}`}>
                                Relatórios
                              </span>
                            </Link>
                          </div>
                        </div>
                      );
                    }

                    if (item.href === "/vendas" && companySettings.ramoAtividade === "CONFECCOES") {
                      return (
                        <div key={item.href} className="relative group/navitem">
                          <details
                            className="group/sales"
                            open={isSalesMenuExpanded}
                            onToggle={(event) => setIsSalesMenuExpanded(event.currentTarget.open)}
                          >
                            <summary
                              title={!isSidebarOpen ? item.label : undefined}
                              className={`group flex cursor-pointer list-none items-center overflow-hidden rounded-2xl px-3 py-2.5 text-sm font-bold transition-colors duration-200 ${
                                isActive && !isSalesReportRoute
                                  ? "bg-orange-500 text-white shadow-md shadow-orange-100"
                                  : "text-slate-600 hover:bg-orange-50 hover:text-orange-600"
                              }`}
                            >
                              <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl transition-colors duration-200 ${isActive && !isSalesReportRoute ? "bg-white/20" : "bg-slate-100 group-hover:bg-orange-100"}`}>
                                {item.icon}
                              </span>
                              <span className={`ml-3 flex-1 whitespace-nowrap transition-all duration-300 ease-in-out ${isSidebarOpen ? "max-w-48 translate-x-0 opacity-100" : "max-w-0 -translate-x-2 overflow-hidden opacity-0"}`}>
                                {item.label}
                              </span>
                              {isSidebarOpen && <ChevronDown className="h-4 w-4 shrink-0 transition-transform group-open/sales:rotate-180" />}
                            </summary>
                            {isSidebarOpen && (
                              <div className="ml-4 mt-1 space-y-1 border-l border-slate-200 pl-3">
                                <Link href="/vendas?view=POS" onClick={handleCloseMobileSidebar} className="flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-bold text-slate-600 hover:bg-orange-50 hover:text-orange-600"><ShoppingCart className="h-4 w-4"/>Nova venda</Link>
                                <details className="group/sales-abrir"><summary className="flex cursor-pointer list-none items-center gap-2 rounded-lg px-3 py-2 text-xs font-bold text-slate-600 hover:bg-orange-50 hover:text-orange-600"><Clock3 className="h-4 w-4"/>Abrir</summary><div className="ml-4 mt-1 space-y-1 border-l border-slate-200 pl-3"><Link href="/vendas?view=ABRIR&tipo=ORCAMENTO" onClick={handleCloseMobileSidebar} className="flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold text-slate-500 hover:bg-orange-50 hover:text-orange-600">Orçamentos</Link><Link href="/vendas?view=ABRIR&tipo=CONDICIONAL" onClick={handleCloseMobileSidebar} className="flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold text-slate-500 hover:bg-orange-50 hover:text-orange-600">Condicionais</Link><Link href="/vendas?view=ABRIR&tipo=PEDIDO" onClick={handleCloseMobileSidebar} className="flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold text-slate-500 hover:bg-orange-50 hover:text-orange-600">Pedidos</Link><Link href="/vendas?view=ABRIR&tipo=ATIVAS" onClick={handleCloseMobileSidebar} className="flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold text-slate-500 hover:bg-orange-50 hover:text-orange-600">Em andamento</Link><Link href="/vendas?view=ABRIR&tipo=GRAVADAS" onClick={handleCloseMobileSidebar} className="flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold text-slate-500 hover:bg-orange-50 hover:text-orange-600">Vendas gravadas</Link></div></details>
                                <details className="group/sales-cadastros">
                                  <summary className="flex cursor-pointer list-none items-center gap-2 rounded-lg px-3 py-2 text-xs font-bold text-slate-600 hover:bg-orange-50 hover:text-orange-600"><ContactRound className="h-4 w-4"/>Cadastros</summary>
                                  <div className="ml-4 mt-1 space-y-1 border-l border-slate-200 pl-3">
                                    <Link href="/vendas?view=CLIENTES" onClick={handleCloseMobileSidebar} className="flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold text-slate-500 hover:bg-orange-50 hover:text-orange-600"><Users className="h-3.5 w-3.5"/>Clientes</Link>
                                    <Link href="/vendas?view=PRODUTOS" onClick={handleCloseMobileSidebar} className="flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold text-slate-500 hover:bg-orange-50 hover:text-orange-600"><Package className="h-3.5 w-3.5"/>Produtos</Link>
                                    <Link href="/vendas?view=VENDEDORES" onClick={handleCloseMobileSidebar} className="flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold text-slate-500 hover:bg-orange-50 hover:text-orange-600"><ContactRound className="h-3.5 w-3.5"/>Vendedores</Link>
                                    <Link href="/vendas?view=FORNECEDORES" onClick={handleCloseMobileSidebar} className="flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold text-slate-500 hover:bg-orange-50 hover:text-orange-600"><Truck className="h-3.5 w-3.5"/>Fornecedores</Link>
                                  </div>
                                </details>
                                <details className="group/sales-caixa">
                                  <summary className="flex cursor-pointer list-none items-center gap-2 rounded-lg px-3 py-2 text-xs font-bold text-slate-600 hover:bg-orange-50 hover:text-orange-600"><Store className="h-4 w-4"/>Caixa</summary>
                                  <div className="ml-4 mt-1 space-y-1 border-l border-slate-200 pl-3">
                                    <Link href="/vendas?view=CAIXA" onClick={handleCloseMobileSidebar} className="flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold text-slate-500 hover:bg-orange-50 hover:text-orange-600"><Store className="h-3.5 w-3.5"/>Operação de caixa</Link>
                                    <Link href="/vendas?view=CREDITOS" onClick={handleCloseMobileSidebar} className="flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold text-slate-500 hover:bg-orange-50 hover:text-orange-600"><Users className="h-3.5 w-3.5"/>Créditos de Clientes</Link>
                                    <Link href="/vendas?view=ESTORNOS" onClick={handleCloseMobileSidebar} className="flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold text-slate-500 hover:bg-orange-50 hover:text-orange-600"><RotateCcw className="h-3.5 w-3.5"/>Estornos</Link>
                                    <Link href="/vendas?view=POS&acao=TROCA" onClick={handleCloseMobileSidebar} className="flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold text-slate-500 hover:bg-orange-50 hover:text-orange-600"><ShoppingCart className="h-3.5 w-3.5"/>Troca / devolução</Link>
                                  </div>
                                </details>
                              </div>
                            )}
                          </details>
                        </div>
                      );
                    }

                    return (
                      <div key={item.href} className="relative group/navitem">
                        <Link
                          href={item.href}
                          data-menu-item={item.href}
                          prefetch={menuLinkPrefetch}
                          title={!isSidebarOpen ? item.label : undefined}
                          onClick={handleCloseMobileSidebar}
                          className={`group flex items-center overflow-hidden rounded-2xl px-3 py-2.5 text-sm font-bold transition-colors duration-200 ${
                            isActive
                              ? "bg-orange-500 text-white shadow-md shadow-orange-100"
                              : "text-slate-600 hover:bg-orange-50 hover:text-orange-600"
                          }`}
                        >
                          <span
                            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl transition-colors duration-200 ${
                              isActive
                                ? "bg-white/20"
                                : "bg-slate-100 group-hover:bg-orange-100"
                            }`}
                          >
                            {item.icon}
                          </span>

                          <span
                            className={`ml-3 flex-1 whitespace-nowrap transition-all duration-300 ease-in-out ${
                              isSidebarOpen
                                ? "max-w-48 translate-x-0 opacity-100"
                                : "max-w-0 -translate-x-2 overflow-hidden opacity-0"
                            }`}
                          >
                            {item.label}
                          </span>

                          {isSidebarOpen && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.preventDefault();
                                e.stopPropagation();
                                toggleFavorite(item.href);
                              }}
                              title={isFav ? "Remover dos favoritos" : "Adicionar aos favoritos"}
                              className={`ml-auto flex h-6 w-6 shrink-0 items-center justify-center rounded-lg transition ${
                                isFav
                                  ? "text-amber-500 opacity-100"
                                  : "text-slate-300 opacity-0 group-hover/navitem:opacity-100 hover:text-amber-500 hover:bg-orange-100/50"
                              }`}
                            >
                              <Star
                                className={`h-3.5 w-3.5 ${
                                  isFav ? "fill-amber-400 text-amber-500" : ""
                                }`}
                              />
                            </button>
                          )}
                        </Link>
                      </div>
                    );
                  })}
                </div>
              );
            })}
          </nav>

          <div className="border-t border-orange-100 p-4 mt-auto space-y-3">
            <div className="hidden lg:block">
              <label className="flex items-center gap-2 cursor-pointer whitespace-nowrap text-xs font-bold text-slate-500 hover:text-orange-600 transition">
                <input
                  type="checkbox"
                  checked={isSidebarLocked}
                  onChange={(event) => {
                    const isChecked = event.target.checked;

                    setIsSidebarLocked(isChecked);
                    setIsSidebarExpanded(isChecked);

                    setCompanyStorageItem(
                      companyId,
                      "contrx_sidebar_locked",
                      String(isChecked),
                    );
                  }}
                  className="rounded border-slate-300 text-orange-500 focus:ring-orange-400"
                />
                <span
                  className={`whitespace-nowrap transition-all duration-300 ease-in-out ${
                    isSidebarOpen
                      ? "max-w-48 opacity-100"
                      : "max-w-0 overflow-hidden opacity-0"
                  }`}
                >
                  Fixar Menu
                </span>
              </label>
            </div>

            <div className="flex min-w-0 items-center gap-2 justify-center lg:justify-start">
              <span className="relative flex h-2.5 w-2.5 shrink-0" title={isApiOnline ? "Banco Online" : "Banco Offline"}>
                <span className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 ${isApiOnline ? "bg-emerald-400" : "bg-red-400"}`}></span>
                <span className={`relative inline-flex rounded-full h-2.5 w-2.5 ${isApiOnline ? "bg-emerald-500" : "bg-red-500"}`}></span>
              </span>

              <button
                type="button"
                onClick={() => setIsWhatsNewOpen(true)}
                title="Ver novidades desta versão"
                className={`group flex items-center gap-1 text-[10px] font-bold text-slate-400 hover:text-orange-600 transition-all duration-300 ease-in-out cursor-pointer ${
                  isSidebarOpen
                    ? "max-w-48 translate-x-0 opacity-100"
                    : "max-w-0 -translate-x-2 overflow-hidden opacity-0"
                }`}
              >
                <span className="hover:underline">v{packageJson.version}</span>
                <span className="opacity-0 group-hover:opacity-100 transition-opacity text-[9px] text-orange-500 font-extrabold">✨</span>
              </button>
              {isSidebarOpen && user && (
                <span
                  title={`Usuário logado: ${user.name || user.username || user.email}`}
                  className="ml-auto min-w-0 truncate text-xs font-semibold text-slate-600 dark:text-slate-300"
                >
                  {user.name || user.username || user.email}
                </span>
              )}
            </div>
          </div>
        </aside>

        <div
          className={`contrx-workspace flex min-h-screen flex-1 flex-col transition-[margin] duration-300 ease-in-out ${
            isSidebarOpen ? "lg:ml-72" : "lg:ml-20"
          }`}
        >
          <header className={`sticky top-0 z-20 flex min-h-14 items-center justify-between gap-3 border-b border-slate-200 bg-white/90 px-3 py-2.5 backdrop-blur print:hidden sm:px-4 lg:h-20 lg:px-6 lg:py-0 ${pathname === "/vendas" ? "lg:hidden" : ""}`}>
            <div className="flex min-w-0 items-center gap-3">
              <div className="min-w-0">
                <p className="text-xs font-semibold text-orange-600 lg:text-sm">
                  Bem-vindo
                </p>
                <h2 className="truncate text-base font-black text-slate-950 sm:text-xl lg:text-2xl">
                  {companySettings.tradeName || companySettings.companyName || "Contrx"}
                </h2>
              </div>
            </div>

            <div className="relative flex shrink-0 items-center gap-2 lg:gap-4">
              <div className="hidden text-right sm:block">
                <p className="text-sm text-slate-500">Olá,</p>
                <p className="font-bold text-slate-900">{userSettings.name}</p>
              </div>

              <Link
                href={isSystemOwner ? "/admin/chamados" : "/suporte"}
                prefetch={menuLinkPrefetch}
                className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-slate-50 border border-slate-200 text-slate-600 hover:bg-orange-50 hover:text-orange-600 transition"
                title={isSystemOwner ? "Gerenciar Chamados" : "Chamados de Suporte"}
              >
                <Bell className="h-5 w-5" />
                {unreadSupportCount > 0 && (
                  <span className="absolute -top-1 -right-1 flex h-5 w-5 items-center justify-center rounded-full bg-red-500 text-[10px] font-black text-white ring-2 ring-white">
                    {unreadSupportCount}
                  </span>
                )}
              </Link>

              <button
                type="button"
                onClick={() => setIsUserMenuOpen(!isUserMenuOpen)}
                aria-label="Abrir menu do usuário"
                aria-expanded={isUserMenuOpen}
                className="flex h-11 w-11 items-center justify-center overflow-hidden rounded-2xl bg-gradient-to-br from-orange-400 to-orange-600 text-lg font-black text-white shadow-md transition hover:scale-105 lg:h-12 lg:w-12"
              >
                {companySettings.logo ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={companySettings.logo}
                    alt={`Logo ${companyDisplayName}`}
                    className="h-full w-full bg-white object-contain p-1.5"
                  />
                ) : (
                  companyLogoFallbackText
                )}
              </button>

              {isUserMenuOpen && (
                <div
                  className={`absolute right-0 top-14 z-50 w-[calc(100vw-1rem)] max-w-72 rounded-3xl border p-3 shadow-2xl transition lg:top-16 ${
                    themeSettings.mode !== "light"
                      ? darkSurfaceClass
                      : "border-orange-100 bg-white shadow-xl"
                  }`}
                >
                  <div
                    className={`mb-2 rounded-2xl px-4 py-3 ${
                      themeSettings.mode !== "light"
                        ? darkInsetSurfaceClass
                        : "bg-orange-50"
                    }`}
                  >
                    <p
                      className={`text-sm font-black ${
                        themeSettings.mode !== "light" ? "text-white" : "text-slate-900"
                      }`}
                    >
                      {userSettings.name}
                    </p>
                    <p
                      className={`text-xs ${
                        themeSettings.mode !== "light" ? "text-slate-400" : "text-slate-500"
                      }`}
                    >
                      {lockedUserEmail}
                    </p>
                  </div>

                  {canAccessTool(user?.role, user?.permissions, "settings") && (
                    <Link
                    href="/configuracoes"
                    prefetch={menuLinkPrefetch}
                    onClick={() => setIsUserMenuOpen(false)}
                    className={`flex w-full items-center gap-3 rounded-2xl px-4 py-3 text-sm font-bold transition ${
                      themeSettings.mode !== "light"
                        ? darkMenuItemClass
                        : "text-slate-600 hover:bg-orange-50 hover:text-orange-600"
                    }`}
                  >
                    ⚙️ Configurações
                    </Link>
                  )}

                  {isSystemOwner && (
                    <Link
                      href="/admin"
                      prefetch={menuLinkPrefetch}
                      onClick={() => setIsUserMenuOpen(false)}
                      className={`flex w-full items-center gap-3 rounded-2xl px-4 py-3 text-sm font-bold transition ${
                        themeSettings.mode !== "light"
                          ? darkMenuItemClass
                          : "text-slate-600 hover:bg-orange-50 hover:text-orange-600"
                      }`}
                    >
                      👑 Painel Administrativo
                    </Link>
                  )}

                  <Link
                    href="/suporte"
                    prefetch={menuLinkPrefetch}
                    onClick={() => setIsUserMenuOpen(false)}
                    className={`flex w-full items-center gap-3 rounded-2xl px-4 py-3 text-sm font-bold transition ${
                      themeSettings.mode !== "light"
                        ? darkMenuItemClass
                        : "text-slate-600 hover:bg-orange-50 hover:text-orange-600"
                    }`}
                  >
                    💬 Suporte
                  </Link>

                  <button
                    type="button"
                    onClick={handleLogout}
                    className={`flex w-full items-center gap-3 rounded-2xl px-4 py-3 text-sm font-bold transition ${
                      themeSettings.mode !== "light"
                        ? "text-red-300 hover:bg-red-950/40 hover:text-red-200"
                        : "text-slate-600 hover:bg-red-50 hover:text-red-600"
                    }`}
                  >
                    ↩️ Sair
                  </button>
                </div>
              )}
            </div>
          </header>

          <main className={`contrx-app-main min-w-0 flex-1 overflow-x-hidden px-3 pb-28 pt-4 sm:px-5 ${pathname === "/vendas" ? "lg:p-2" : "lg:px-6 lg:py-6"}`}>
            {isCommercialAccessBlocked ? (
              <CommercialAccessBlockedPanel
                status={user?.subscriptionStatus}
                trialEndsAtLabel={trialEndsAtLabel}
              />
            ) : (
              <>
                <AdminImpersonateBanner />
                {!settingsReady || !businessRouteAllowed || !currentToolAllowed ? (
                  <div role="status" className="rounded-xl border bg-white p-8 text-center text-slate-600">
                    {settingsError ? <>Não foi possível carregar a configuração da empresa. <button className="font-bold underline" onClick={() => window.location.reload()}>Tentar novamente</button></> : "Preparando seu ambiente…"}
                  </div>
                ) : children}
                {settingsReady && companySettings.ramoAtividade !== "CONFECCOES" && businessRouteAllowed && <AgendaNotificationListener />}
              </>
            )}
          </main>

          <nav
            className={`contrx-mobile-bottom-nav fixed inset-x-0 bottom-0 z-30 border-t px-2 pb-[calc(env(safe-area-inset-bottom)+0.45rem)] pt-1.5 shadow-[0_-18px_45px_rgba(15,23,42,0.12)] backdrop-blur print:hidden lg:hidden ${
              themeSettings.mode !== "light"
                ? darkMobileNavClass
                : "border-orange-100 bg-white/95"
            }`}
            aria-label="Navegação principal mobile"
          >
            <div className="flex gap-1.5 overflow-x-auto pb-1">
              {visibleMenuItems.map((item) => {
                const isActive = isActiveRoute(item.href);

                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    prefetch={menuLinkPrefetch}
                    className={`flex min-w-[4.85rem] flex-col items-center justify-center gap-1 rounded-2xl px-2 py-2 text-[11px] font-black transition ${
                      isActive
                        ? "bg-orange-500 text-white shadow-md shadow-orange-100"
                        : themeSettings.mode !== "light"
                          ? darkMobileItemClass
                          : "bg-slate-50 text-slate-600 hover:bg-orange-50 hover:text-orange-600"
                    }`}
                  >
                    <span className="text-base leading-none">{item.icon}</span>
                    <span className="max-w-[4.6rem] text-center leading-tight">{item.label}</span>
                  </Link>
                );
              })}
            </div>
          </nav>

          <GlobalMinimizedModalDock />
        </div>


        {isSettingsOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 px-4 py-6 backdrop-blur-sm">
            <div className="contrx-modal-panel flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-[2rem] border border-orange-100 bg-white shadow-2xl">
              <div className="border-b border-slate-100 bg-gradient-to-r from-orange-50 via-white to-white px-6 py-5 lg:px-8">
                <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                  <div>
                    <div className="mb-3 inline-flex items-center gap-2 rounded-full bg-orange-100 px-3 py-1 text-xs font-black uppercase tracking-wide text-orange-700">
                      ⚙️ Central de configuração
                    </div>
                    <h2 className="text-2xl font-black text-slate-950">
                      Configurações do Contrx
                    </h2>
                    <p className="mt-1 text-sm font-medium text-slate-500">
                      Gerencie os dados do usuário, empresa, contato, endereço e segurança do sistema.
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={handleCloseSettings}
                    className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white text-xl font-black text-slate-500 shadow-sm transition hover:bg-red-50 hover:text-red-600"
                    aria-label="Fechar configurações"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </div>
              </div>

              <div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-[260px_1fr]">
                <aside className="border-b border-slate-100 bg-slate-50 p-4 lg:border-b-0 lg:border-r">
                  <div className="rounded-3xl bg-white p-4 shadow-sm">
                    <div className="flex items-center gap-3">
                      <div className="flex h-14 w-14 items-center justify-center overflow-hidden rounded-2xl bg-gradient-to-br from-orange-400 to-orange-600 text-xl font-black text-white">
                        {companySettings.logo ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={companySettings.logo}
                            alt={`Logo ${companyDisplayName}`}
                            className="h-full w-full bg-white object-contain p-1.5"
                          />
                        ) : (
                          companyLogoFallbackText
                        )}
                      </div>
                      <div>
                        <p className="text-sm font-black text-slate-900">
                          {userSettings.name}
                        </p>
                        <p className="text-xs font-medium text-slate-500">
                          Administrador
                        </p>
                      </div>
                    </div>

                    <div className="mt-4 rounded-2xl bg-orange-50 px-3 py-3">
                      <p className="text-xs font-bold text-orange-700">Empresa</p>
                      <p className="mt-1 truncate text-sm font-black text-slate-900">
                        {companySettings.tradeName || companySettings.companyName || "Não cadastrada"}
                      </p>
                    </div>
                  </div>

                  <div className="mt-4 space-y-2">
                    <button
                      type="button"
                      onClick={() => setActiveSettingsTab("company")}
                      className={`flex w-full items-center gap-3 rounded-2xl px-4 py-3 text-left text-sm font-black transition ${
                        activeSettingsTab === "company"
                          ? "bg-orange-500 text-white shadow-md shadow-orange-100"
                          : "bg-white text-slate-600 hover:bg-orange-50 hover:text-orange-600"
                      }`}
                    >
                      🏢 Cadastro da empresa
                    </button>

                    <button
                      type="button"
                      onClick={() => setActiveSettingsTab("user")}
                      className={`flex w-full items-center gap-3 rounded-2xl px-4 py-3 text-left text-sm font-black transition ${
                        activeSettingsTab === "user"
                          ? "bg-orange-500 text-white shadow-md shadow-orange-100"
                          : "bg-white text-slate-600 hover:bg-orange-50 hover:text-orange-600"
                      }`}
                    >
                      👤 Dados do usuário
                    </button>
                  </div>

                  {isSystemOwner && (
                    <button
                      type="button"
                      onClick={handleOpenResetModal}
                      className="mt-6 flex w-full items-center justify-center gap-2 rounded-2xl bg-red-500 px-4 py-3 text-sm font-black text-white shadow-md shadow-red-100 transition hover:bg-red-600"
                    >
                      🗑️ Resetar dados de teste
                    </button>
                  )}
                </aside>

                <section className="min-h-0 overflow-y-auto p-5 lg:p-8">
                  {successMessage && (
                    <div className="mb-5 rounded-2xl border border-emerald-100 bg-emerald-50 px-4 py-3 text-sm font-bold text-emerald-700">
                      {successMessage}
                    </div>
                  )}

                  {activeSettingsTab === "company" && (
                    <div className="space-y-6">
                      <div>
                        <h3 className="text-xl font-black text-slate-950">
                          Cadastro da empresa
                        </h3>
                        <p className="mt-1 text-sm font-medium text-slate-500">
                          Essas informações serão usadas em contratos, recibos, cobranças e documentos do Contrx.
                        </p>
                      </div>

                      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                        <label className="space-y-2">
                          <span className="text-xs font-black uppercase tracking-wide text-slate-500">
                            Razão social
                          </span>
                          <input
                            type="text"
                            value={companySettings.companyName}
                            onChange={(event) =>
                              setCompanySettings({
                                ...companySettings,
                                companyName: event.target.value,
                              })
                            }
                            placeholder="Ex: Contrx Gestão de Locações LTDA"
                            className="w-full rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold outline-none transition focus:border-orange-400 focus:ring-4 focus:ring-orange-100"
                          />
                        </label>

                        <label className="space-y-2">
                          <span className="text-xs font-black uppercase tracking-wide text-slate-500">
                            Nome fantasia
                          </span>
                          <input
                            type="text"
                            value={companySettings.tradeName}
                            onChange={(event) =>
                              setCompanySettings({
                                ...companySettings,
                                tradeName: event.target.value,
                              })
                            }
                            placeholder="Ex: Contrx"
                            className="w-full rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold outline-none transition focus:border-orange-400 focus:ring-4 focus:ring-orange-100"
                          />
                        </label>

                        <label className="space-y-2">
                          <span className="text-xs font-black uppercase tracking-wide text-slate-500">
                            CPF/CNPJ
                          </span>
                          <input
                            type="text"
                            value={companySettings.document}
                            onChange={(event) =>
                              setCompanySettings({
                                ...companySettings,
                                document: formatDocument(event.target.value),
                              })
                            }
                            placeholder="00.000.000/0000-00"
                            className="w-full rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold outline-none transition focus:border-orange-400 focus:ring-4 focus:ring-orange-100"
                          />
                        </label>

                        <label className="space-y-2">
                          <span className="text-xs font-black uppercase tracking-wide text-slate-500">
                            Inscrição estadual
                          </span>
                          <input
                            type="text"
                            value={companySettings.stateRegistration}
                            onChange={(event) =>
                              setCompanySettings({
                                ...companySettings,
                                stateRegistration: event.target.value,
                              })
                            }
                            placeholder="Isento ou número da inscrição"
                            className="w-full rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold outline-none transition focus:border-orange-400 focus:ring-4 focus:ring-orange-100"
                          />
                        </label>

                        <label className="space-y-2">
                          <span className="text-xs font-black uppercase tracking-wide text-slate-500">
                            Inscrição municipal
                          </span>
                          <input
                            type="text"
                            value={companySettings.municipalRegistration}
                            onChange={(event) =>
                              setCompanySettings({
                                ...companySettings,
                                municipalRegistration: event.target.value,
                              })
                            }
                            placeholder="Número da inscrição municipal"
                            className="w-full rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold outline-none transition focus:border-orange-400 focus:ring-4 focus:ring-orange-100"
                          />
                        </label>

                        <label className="space-y-2">
                          <span className="text-xs font-black uppercase tracking-wide text-slate-500">
                            Telefone
                          </span>
                          <input
                            type="text"
                            value={companySettings.phone}
                            onChange={(event) =>
                              setCompanySettings({
                                ...companySettings,
                                phone: formatPhone(event.target.value),
                              })
                            }
                            placeholder="(00) 00000-0000"
                            className="w-full rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold outline-none transition focus:border-orange-400 focus:ring-4 focus:ring-orange-100"
                          />
                        </label>

                        <label className="space-y-2 md:col-span-2">
                          <span className="text-xs font-black uppercase tracking-wide text-slate-500">
                            E-mail comercial
                          </span>
                          <input
                            type="email"
                            value={companySettings.email}
                            onChange={(event) =>
                              setCompanySettings({
                                ...companySettings,
                                email: event.target.value,
                              })
                            }
                            placeholder="empresa@contrx.com.br"
                            className="w-full rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold outline-none transition focus:border-orange-400 focus:ring-4 focus:ring-orange-100"
                          />
                        </label>
                      </div>

                      <div className="rounded-3xl border border-orange-100 bg-orange-50/60 p-5">
                        <div className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
                          <div>
                            <h4 className="text-sm font-black uppercase tracking-wide text-slate-600">
                              Dados Pix da empresa
                            </h4>
                            <p className="mt-1 text-sm font-medium text-slate-500">
                              Informe a chave Pix que será usada em cobranças, recibos e documentos financeiros.
                            </p>
                          </div>

                          <div className="rounded-full bg-white px-3 py-1 text-xs font-black text-orange-700 shadow-sm">
                            Pix
                          </div>
                        </div>

                        <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-3">
                          <label className="space-y-2">
                            <span className="text-xs font-black uppercase tracking-wide text-slate-500">
                              Tipo da chave Pix
                            </span>
                            <select
                              value={companySettings.pixKeyType}
                              onChange={(event) => {
                                const pixKeyType = event.target.value as PixKeyType;

                                setCompanySettings({
                                  ...companySettings,
                                  pixKeyType,
                                  pixKey: formatPixKey(companySettings.pixKey, pixKeyType),
                                });
                              }}
                              className="w-full rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold outline-none transition focus:border-orange-400 focus:ring-4 focus:ring-orange-100"
                            >
                              {pixKeyTypeOptions.map((option) => (
                                <option key={option.value} value={option.value}>
                                  {option.label}
                                </option>
                              ))}
                            </select>
                          </label>

                          <label className="space-y-2 md:col-span-2">
                            <span className="text-xs font-black uppercase tracking-wide text-slate-500">
                              Chave Pix
                            </span>
                            <input
                              type={companySettings.pixKeyType === "email" ? "email" : "text"}
                              value={companySettings.pixKey}
                              onChange={(event) =>
                                setCompanySettings({
                                  ...companySettings,
                                  pixKey: formatPixKey(event.target.value, companySettings.pixKeyType),
                                })
                              }
                              placeholder={getPixKeyPlaceholder(companySettings.pixKeyType)}
                              className="w-full rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold outline-none transition focus:border-orange-400 focus:ring-4 focus:ring-orange-100"
                            />
                          </label>
                        </div>
                      </div>

                      <div className="rounded-3xl border border-slate-100 bg-slate-50 p-5">
                        <h4 className="text-sm font-black uppercase tracking-wide text-slate-600">
                          Endereço da empresa
                        </h4>

                        <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-4">
                          <label className="space-y-2">
                            <span className="text-xs font-black uppercase tracking-wide text-slate-500">
                              CEP
                            </span>
                            <input
                              type="text"
                              value={companySettings.zipCode}
                              onChange={(event) =>
                                setCompanySettings({
                                  ...companySettings,
                                  zipCode: formatZipCode(event.target.value),
                                })
                              }
                              placeholder="00000-000"
                              className="w-full rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold outline-none transition focus:border-orange-400 focus:ring-4 focus:ring-orange-100"
                            />
                          </label>

                          <label className="space-y-2 md:col-span-2">
                            <span className="text-xs font-black uppercase tracking-wide text-slate-500">
                              Endereço
                            </span>
                            <input
                              type="text"
                              value={companySettings.address}
                              onChange={(event) =>
                                setCompanySettings({
                                  ...companySettings,
                                  address: event.target.value,
                                })
                              }
                              placeholder="Rua, avenida, travessa..."
                              className="w-full rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold outline-none transition focus:border-orange-400 focus:ring-4 focus:ring-orange-100"
                            />
                          </label>

                          <label className="space-y-2">
                            <span className="text-xs font-black uppercase tracking-wide text-slate-500">
                              Número
                            </span>
                            <input
                              type="text"
                              value={companySettings.number}
                              onChange={(event) =>
                                setCompanySettings({
                                  ...companySettings,
                                  number: event.target.value,
                                })
                              }
                              placeholder="Nº"
                              className="w-full rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold outline-none transition focus:border-orange-400 focus:ring-4 focus:ring-orange-100"
                            />
                          </label>

                          <label className="space-y-2">
                            <span className="text-xs font-black uppercase tracking-wide text-slate-500">
                              Bairro
                            </span>
                            <input
                              type="text"
                              value={companySettings.neighborhood}
                              onChange={(event) =>
                                setCompanySettings({
                                  ...companySettings,
                                  neighborhood: event.target.value,
                                })
                              }
                              placeholder="Centro"
                              className="w-full rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold outline-none transition focus:border-orange-400 focus:ring-4 focus:ring-orange-100"
                            />
                          </label>

                          <label className="space-y-2 md:col-span-2">
                            <span className="text-xs font-black uppercase tracking-wide text-slate-500">
                              Cidade
                            </span>
                            <input
                              type="text"
                              value={companySettings.city}
                              onChange={(event) =>
                                setCompanySettings({
                                  ...companySettings,
                                  city: event.target.value,
                                })
                              }
                              placeholder="Rolim de Moura"
                              className="w-full rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold outline-none transition focus:border-orange-400 focus:ring-4 focus:ring-orange-100"
                            />
                          </label>

                          <label className="space-y-2">
                            <span className="text-xs font-black uppercase tracking-wide text-slate-500">
                              UF
                            </span>
                            <input
                              type="text"
                              value={companySettings.state}
                              onChange={(event) =>
                                setCompanySettings({
                                  ...companySettings,
                                  state: event.target.value.toUpperCase().slice(0, 2),
                                })
                              }
                              placeholder="RO"
                              className="w-full rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold outline-none transition focus:border-orange-400 focus:ring-4 focus:ring-orange-100"
                            />
                          </label>
                        </div>
                      </div>
                    </div>
                  )}

                  {activeSettingsTab === "user" && (
                    <div className="space-y-6">
                      <div>
                        <h3 className="text-xl font-black text-slate-950">
                          Dados do usuário
                        </h3>
                        <p className="mt-1 text-sm font-medium text-slate-500">
                          Atualize os dados exibidos no cabeçalho do sistema e altere a senha de acesso.
                        </p>
                      </div>

                      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                        <label className="space-y-2">
                          <span className="text-xs font-black uppercase tracking-wide text-slate-500">
                            Nome
                          </span>
                          <input
                            type="text"
                            value={userSettings.name}
                            onChange={(event) =>
                              setUserSettings({
                                ...userSettings,
                                name: event.target.value,
                              })
                            }
                            placeholder="Nome do usuário"
                            className="w-full rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold outline-none transition focus:border-orange-400 focus:ring-4 focus:ring-orange-100"
                          />
                        </label>

                        <label className="space-y-2">
                          <span className="text-xs font-black uppercase tracking-wide text-slate-500">
                            E-mail
                          </span>
                          <input
                            type="email"
                            value={lockedUserEmail}
                            readOnly
                            disabled
                            placeholder="usuario@contrx.com.br"
                            className="w-full cursor-not-allowed rounded-2xl border border-slate-200 bg-slate-100 px-4 py-3 text-sm font-semibold text-slate-500 outline-none"
                          />
                          <span className="text-xs font-semibold text-slate-500">
                            O e-mail de acesso não pode ser alterado após o cadastro.
                          </span>
                        </label>
                      </div>

                      <div className="rounded-3xl border border-slate-100 bg-slate-50 p-5">
                        <div className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
                          <div>
                            <h4 className="text-sm font-black uppercase tracking-wide text-slate-600">
                              Alterar senha
                            </h4>
                            <p className="mt-1 text-sm font-medium text-slate-500">
                              Preencha os campos abaixo somente quando desejar trocar a senha.
                            </p>
                          </div>

                          <div className="rounded-full bg-orange-100 px-3 py-1 text-xs font-black text-orange-700">
                            Segurança
                          </div>
                        </div>

                        {passwordError && (
                          <div className="mt-4 rounded-2xl border border-red-100 bg-red-50 px-4 py-3 text-sm font-bold text-red-700">
                            {passwordError}
                          </div>
                        )}

                        <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-3">
                          <label className="space-y-2">
                            <span className="text-xs font-black uppercase tracking-wide text-slate-500">
                              Senha atual
                            </span>
                            <input
                              type="password"
                              value={passwordSettings.currentPassword}
                              onChange={(event) =>
                                setPasswordSettings({
                                  ...passwordSettings,
                                  currentPassword: event.target.value,
                                })
                              }
                              placeholder="Digite a senha atual"
                              className="w-full rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold outline-none transition focus:border-orange-400 focus:ring-4 focus:ring-orange-100"
                            />
                          </label>

                          <label className="space-y-2">
                            <span className="text-xs font-black uppercase tracking-wide text-slate-500">
                              Nova senha
                            </span>
                            <input
                              type="password"
                              value={passwordSettings.newPassword}
                              onChange={(event) =>
                                setPasswordSettings({
                                  ...passwordSettings,
                                  newPassword: event.target.value,
                                })
                              }
                              placeholder="Digite a nova senha"
                              className="w-full rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold outline-none transition focus:border-orange-400 focus:ring-4 focus:ring-orange-100"
                            />
                          </label>

                          <label className="space-y-2">
                            <span className="text-xs font-black uppercase tracking-wide text-slate-500">
                              Confirmar senha
                            </span>
                            <input
                              type="password"
                              value={passwordSettings.confirmPassword}
                              onChange={(event) =>
                                setPasswordSettings({
                                  ...passwordSettings,
                                  confirmPassword: event.target.value,
                                })
                              }
                              placeholder="Repita a nova senha"
                              className="w-full rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold outline-none transition focus:border-orange-400 focus:ring-4 focus:ring-orange-100"
                            />
                          </label>
                        </div>
                      </div>
                    </div>
                  )}
                </section>
              </div>

              <div className="flex flex-col-reverse gap-3 border-t border-slate-100 bg-white px-6 py-5 sm:flex-row sm:items-center sm:justify-between lg:px-8">
                <div className="min-w-0">
                  {settingsErrorMessage ? (
                    <p className="rounded-2xl border border-red-100 bg-red-50 px-4 py-3 text-xs font-bold text-red-700">
                      {settingsErrorMessage}
                    </p>
                  ) : successMessage ? (
                    <p className="rounded-2xl border border-emerald-100 bg-emerald-50 px-4 py-3 text-xs font-bold text-emerald-700">
                      {successMessage}
                    </p>
                  ) : (
                    <p className="text-xs font-semibold text-slate-400">
                      As configurações serão sincronizadas com o backend ao salvar.
                    </p>
                  )}
                </div>

                <div className="flex justify-end gap-3">
                  <button
                    type="button"
                    onClick={handleCloseSettings}
                    disabled={isSettingsSaving}
                    className="rounded-2xl px-5 py-3 text-sm font-black text-slate-600 transition hover:bg-slate-100"
                  >
                    Cancelar
                  </button>

                  <button
                    type="button"
                    onClick={handleSaveSettings}
                    disabled={isSettingsSaving}
                    className="inline-flex items-center justify-center gap-2 rounded-2xl bg-orange-500 px-6 py-3 text-sm font-black text-white shadow-md shadow-orange-100 transition hover:bg-orange-600 disabled:cursor-not-allowed disabled:opacity-70"
                  >
                    {isSettingsSaving && <Loader2 className="h-4 w-4 animate-spin" />}
                    {isSettingsSaving ? "Salvando..." : "Salvar configurações"}
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {isResetModalOpen && isSystemOwner && (
          <div className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/60 px-4 py-6 backdrop-blur-sm">
            <div className="contrx-modal-panel flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-[2rem] border border-red-100 bg-white shadow-2xl">
              <div className="border-b border-red-100 bg-gradient-to-r from-red-50 via-white to-white px-6 py-5">
                <div className="flex items-start justify-between gap-4">
                  <div className="flex items-start gap-4">
                    <div className="flex h-14 w-14 items-center justify-center rounded-3xl bg-red-100 text-2xl">
                      🗑️
                    </div>
                    <div>
                      <div className="inline-flex rounded-full bg-red-100 px-3 py-1 text-xs font-black uppercase tracking-wide text-red-700">
                        Ação crítica
                      </div>
                      <h2 className="mt-3 text-2xl font-black text-slate-950">
                        Resetar dados de teste
                      </h2>
                      <p className="mt-1 text-sm font-medium leading-6 text-slate-500">
                        Selecione os módulos que deseja limpar. Essa ação remove os dados locais do navegador e não pode ser desfeita.
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={handleCloseResetModal}
                    className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white text-xl font-black text-slate-500 shadow-sm transition hover:bg-red-50 hover:text-red-600"
                    aria-label="Fechar reset de dados"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </div>
              </div>

              <div className="min-h-0 flex-1 overflow-y-auto p-6">
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  {resetModuleOptions.map((option) => (
                      <button
                        key={option.key}
                        type="button"
                        onClick={() => handleToggleResetOption(option.key)}
                        className={`rounded-3xl border p-4 text-left transition ${
                          resetOptions[option.key]
                            ? "border-red-300 bg-red-50 shadow-sm shadow-red-100"
                            : "border-slate-200 bg-white hover:border-red-200 hover:bg-red-50/40"
                        }`}
                      >
                        <div className="flex items-start gap-3">
                          <div
                            className={`flex h-11 w-11 items-center justify-center rounded-2xl text-xl ${
                              resetOptions[option.key] ? "bg-red-500 text-white" : "bg-slate-100"
                            }`}
                          >
                            {option.icon}
                          </div>

                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-3">
                            <p className="text-sm font-black text-slate-900">
                              {option.label}
                            </p>
                            <span
                              className={`flex h-5 w-5 items-center justify-center rounded-md border text-xs font-black ${
                                resetOptions[option.key]
                                  ? "border-red-500 bg-red-500 text-white"
                                  : "border-slate-300 bg-white text-transparent"
                              }`}
                            >
                              ✓
                            </span>
                          </div>
                          <p className="mt-1 text-xs font-semibold leading-5 text-slate-500">
                            {option.description}
                          </p>
                        </div>
                        </div>
                      </button>
                  ))}
                </div>

                <div className="mt-5 rounded-3xl border border-amber-100 bg-amber-50 px-4 py-4">
                  <p className="text-sm font-black text-amber-800">
                    Confirmação obrigatória
                  </p>
                  <p className="mt-1 text-sm font-semibold leading-6 text-amber-700">
                    Para evitar exclusão acidental, digite <strong>CONFIRMAR</strong> no campo abaixo.
                  </p>

                  <input
                    type="text"
                    value={resetConfirmationText}
                    onChange={(event) => {
                      setResetConfirmationText(event.target.value);
                      setResetError("");
                    }}
                    placeholder="Digite CONFIRMAR"
                    className="mt-3 w-full rounded-2xl border border-amber-200 bg-white px-4 py-3 text-sm font-black uppercase outline-none transition placeholder:normal-case placeholder:font-semibold focus:border-red-400 focus:ring-4 focus:ring-red-100"
                  />
                </div>

                {resetError && (
                  <div className="mt-4 rounded-2xl border border-red-100 bg-red-50 px-4 py-3 text-sm font-bold text-red-700">
                    {resetError}
                  </div>
                )}
              </div>

              <div className="flex flex-col-reverse gap-3 border-t border-slate-100 bg-white px-6 py-5 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  onClick={handleCloseResetModal}
                  className="rounded-2xl bg-slate-100 px-5 py-3 text-sm font-black text-slate-700 transition hover:bg-slate-200"
                >
                  Cancelar
                </button>

                <button
                  type="button"
                  onClick={handleConfirmResetData}
                  className="rounded-2xl bg-red-500 px-6 py-3 text-sm font-black text-white shadow-md shadow-red-100 transition hover:bg-red-600"
                >
                  Confirmar limpeza
                </button>
              </div>
            </div>
          </div>
        )}
        <WhatsNewModal
          isOpen={isWhatsNewOpen}
          onClose={handleCloseWhatsNew}
          currentVersion={packageJson.version}
        />
      </div>
    </AuthGuard>
  );
}
