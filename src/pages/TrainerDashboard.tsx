import { useEffect, useMemo, useState } from "react";
import { useAuthStore } from "../store/authStore";
import { useCartStore } from "../store/cartStore";

type RazorpayHandlerResponse = {
  razorpay_payment_id: string;
  razorpay_order_id: string;
  razorpay_signature: string;
};

type RazorpayOptions = {
  key: string;
  amount: number;
  currency: string;
  order_id: string;
  name?: string;
  description?: string;
  prefill?: {
    name?: string;
    email?: string;
    contact?: string;
  };
  theme?: {
    color?: string;
  };
  handler: (response: RazorpayHandlerResponse) => void;
  modal?: {
    ondismiss?: () => void;
  };
};

declare global {
  interface Window {
    Razorpay?: new (options: RazorpayOptions) => {
      open: () => void;
      on: (event: string, handler: (response: { error?: { description?: string } }) => void) => void;
    };
  }
}

type CatalogCategory = {
  name: string;
  slug: string;
  _count?: { products: number };
};

type ProductImage = { url: string };

type ProductCategory = {
  name?: string;
  slug?: string;
};

type Product = {
  id: number;
  title: string;
  slug: string;
  description?: string;
  price: number | string;
  stock: number;
  category?: ProductCategory;
  productImages?: ProductImage[];
};

type CatalogResponse = {
  products: Product[];
  total: number;
  categories?: CatalogCategory[];
};

type OrderRow = {
  id: number;
  order_code: string;
  amount: number;
  items_json?: string;
  item_count?: number;
  currency: string;
  status: string;
  payment_status: string;
  created_at: string;
};

type OrderItem = {
  productId: number;
  title?: string;
  price: number;
  quantity: number;
};

type TabKey = "home" | "products" | "combos" | "deals" | "cart" | "orders";

type HeroSettings = {
  badge?: string | null;
  title: string;
  subtitle?: string | null;
  primaryLabel?: string | null;
  primaryAction?: string | null;
  secondaryLabel?: string | null;
  secondaryAction?: string | null;
  imageUrl?: string | null;
  imageAlt?: string | null;
  slides?: { url: string; alt?: string | null }[];
};

type CheckoutResponse = {
  orderId: number;
  orderCode: string;
  amount: number;
  currency: string;
  razorpay: {
    keyId: string;
    orderId: string;
    amount: number;
    currency: string;
  };
};

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || "http://localhost:4010/api";

const parseItems = (itemsJson?: string): OrderItem[] => {
  if (!itemsJson) return [];
  try {
    const parsed = JSON.parse(itemsJson);
    if (!Array.isArray(parsed)) return [];
    return parsed.map((item) => ({
      productId: Number(item.productId || 0),
      title: item.title,
      price: Number(item.price || 0),
      quantity: Number(item.quantity || 1)
    }));
  } catch (error) {
    return [];
  }
};

const getProductGroup = (product: Product) => {
  const category = `${product.category?.slug || ""} ${product.category?.name || ""}`.toLowerCase();
  const title = product.title.toLowerCase();
  if (/combo|bundle|kit|stack/.test(category) || /combo|bundle|kit|stack/.test(title)) return "combos";
  if (/deal|sale|offer|hot/.test(category) || /deal|sale|offer|hot/.test(title)) return "deals";
  return "products";
};

const formatCurrency = (value: number) => `₹${Number(value || 0).toLocaleString("en-IN")}`;

const formatShortDate = (value?: string) => {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
};

const loadRazorpayScript = () =>
  new Promise<boolean>((resolve) => {
    if (window.Razorpay) {
      resolve(true);
      return;
    }
    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.async = true;
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });

const tabPalette: Record<TabKey, { dot: string; gradient: string }> = {
  home: { dot: "bg-emerald-400", gradient: "from-emerald-500/80 via-cyan-500/70 to-blue-500/80" },
  products: { dot: "bg-sky-400", gradient: "from-sky-500/80 via-indigo-500/70 to-violet-500/80" },
  combos: { dot: "bg-fuchsia-400", gradient: "from-fuchsia-500/80 via-pink-500/70 to-rose-500/80" },
  deals: { dot: "bg-amber-400", gradient: "from-amber-400/80 via-orange-500/70 to-red-500/80" },
  cart: { dot: "bg-purple-400", gradient: "from-purple-500/80 via-indigo-500/70 to-cyan-500/80" },
  orders: { dot: "bg-lime-400", gradient: "from-lime-400/80 via-emerald-500/70 to-teal-500/80" }
};

const accentPalette = [
  "from-emerald-400/30 via-cyan-400/20 to-blue-500/30",
  "from-fuchsia-400/30 via-rose-400/20 to-amber-300/30",
  "from-indigo-400/30 via-sky-400/20 to-teal-300/30",
  "from-amber-300/30 via-orange-400/20 to-red-400/30",
  "from-lime-400/30 via-emerald-400/20 to-teal-400/30",
  "from-sky-400/30 via-indigo-400/20 to-violet-400/30"
];

export const TrainerDashboard = () => {
  const { user } = useAuthStore();
  const { items, addItem, updateQuantity, removeItem, clearCart } = useCartStore();
  const [catalog, setCatalog] = useState<Product[]>([]);
  const [catalogMeta, setCatalogMeta] = useState<{ total: number; categories: CatalogCategory[] }>({
    total: 0,
    categories: []
  });
  const [activeTab, setActiveTab] = useState<TabKey>("home");
  const [query, setQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [orders, setOrders] = useState<OrderRow[]>([]);
  const [loadingCatalog, setLoadingCatalog] = useState(true);
  const [catalogError, setCatalogError] = useState("");
  const [orderError, setOrderError] = useState("");
  const [placingOrder, setPlacingOrder] = useState(false);
  const [heroSettings, setHeroSettings] = useState<HeroSettings>({
    badge: "Partner Network",
    title: "Partner Commerce Suite",
    subtitle: "Wholesale access, curated bundles, and priority fulfillment for your gym.",
    primaryLabel: "Browse Products",
    primaryAction: "products",
    secondaryLabel: "View Deals",
    secondaryAction: "deals",
    imageUrl: "",
    imageAlt: "Trainer hero",
    slides: []
  });
  const [heroLoading, setHeroLoading] = useState(true);
  const [heroIndex, setHeroIndex] = useState(0);
  const [heroPaused, setHeroPaused] = useState(false);

  const cartCount = useMemo(() => items.reduce((sum, item) => sum + item.quantity, 0), [items]);
  const cartTotal = useMemo(() => items.reduce((sum, item) => sum + item.price * item.quantity, 0), [items]);
  const heroSlides = useMemo(() => {
    const slides = Array.isArray(heroSettings.slides)
      ? heroSettings.slides.filter((slide) => slide && slide.url)
      : [];
    if (slides.length) return slides;
    if (heroSettings.imageUrl) {
      return [{ url: heroSettings.imageUrl, alt: heroSettings.imageAlt || "Trainer hero" }];
    }
    return [];
  }, [heroSettings]);

  const catalogGroups = useMemo(() => {
    const groups = { products: [] as Product[], combos: [] as Product[], deals: [] as Product[] };
    catalog.forEach((product) => {
      const group = getProductGroup(product);
      if (group === "combos") groups.combos.push(product);
      else if (group === "deals") groups.deals.push(product);
      else groups.products.push(product);
    });
    return groups;
  }, [catalog]);

  const featuredProducts = useMemo(() => catalogGroups.products.slice(0, 6), [catalogGroups.products]);
  const featuredCombos = useMemo(() => catalogGroups.combos.slice(0, 3), [catalogGroups.combos]);
  const featuredDeals = useMemo(() => catalogGroups.deals.slice(0, 3), [catalogGroups.deals]);

  const filteredProducts = useMemo(() => {
    let filtered = catalog;
    if (activeTab === "products") filtered = filtered.filter((product) => getProductGroup(product) === "products");
    if (activeTab === "combos") filtered = filtered.filter((product) => getProductGroup(product) === "combos");
    if (activeTab === "deals") filtered = filtered.filter((product) => getProductGroup(product) === "deals");
    if (categoryFilter !== "all") {
      filtered = filtered.filter(
        (product) =>
          product.category?.slug === categoryFilter ||
          product.category?.name?.toLowerCase() === categoryFilter.toLowerCase()
      );
    }
    if (query.trim()) {
      const needle = query.trim().toLowerCase();
      filtered = filtered.filter((product) => product.title.toLowerCase().includes(needle));
    }
    return filtered;
  }, [activeTab, catalog, categoryFilter, query]);

  useEffect(() => {
    const loadCatalog = async () => {
      setLoadingCatalog(true);
      setCatalogError("");
      try {
        const response = await fetch(`${API_BASE_URL}/store/products?limit=36`);
        const data = (await response.json()) as CatalogResponse & { message?: string };
        if (!response.ok) {
          throw new Error(data?.message || "Failed to load catalog");
        }
        setCatalog(data.products || []);
        setCatalogMeta({ total: data.total || 0, categories: data.categories || [] });
      } catch (error) {
        setCatalogError(error instanceof Error ? error.message : "Unable to load catalog");
      } finally {
        setLoadingCatalog(false);
      }
    };
    loadCatalog();
  }, []);

  const loadOrders = async () => {
    const response = await fetch(`${API_BASE_URL}/trainer/orders`, {
      credentials: "include"
    });
    const data = await response.json().catch(() => ({}));
    if (response.ok) {
      setOrders(data.orders || []);
    }
  };

  useEffect(() => {
    loadOrders();
  }, []);

  useEffect(() => {
    const loadHero = async () => {
      setHeroLoading(true);
      try {
        const response = await fetch(`${API_BASE_URL}/dashboard/hero`, { credentials: "include" });
        const data = await response.json().catch(() => ({}));
        if (response.ok && data?.title) {
          setHeroSettings((prev) => ({
            ...prev,
            ...data,
            slides: Array.isArray(data.slides) ? data.slides : prev.slides
          }));
        }
      } catch (error) {
        // keep defaults
      } finally {
        setHeroLoading(false);
      }
    };
    loadHero();
  }, []);

  useEffect(() => {
    setHeroIndex(0);
  }, [heroSlides.length]);

  useEffect(() => {
    if (heroSlides.length <= 1 || heroPaused) return;
    const timer = window.setInterval(() => {
      setHeroIndex((prev) => (prev + 1) % heroSlides.length);
    }, 6000);
    return () => window.clearInterval(timer);
  }, [heroPaused, heroSlides.length]);

  const placeOrder = async () => {
    if (!items.length || placingOrder) return;
    setOrderError("");
    setPlacingOrder(true);
    try {
      const scriptLoaded = await loadRazorpayScript();
      if (!scriptLoaded) {
        throw new Error("Razorpay failed to load. Check your connection.");
      }
      const response = await fetch(`${API_BASE_URL}/trainer/checkout`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          source: "MERCH",
          items: items.map((item) => ({
            productId: item.id,
            title: item.title,
            price: item.price,
            quantity: item.quantity
          }))
        })
      });
      const data = (await response.json().catch(() => ({}))) as CheckoutResponse & { message?: string };
      if (!response.ok) {
        throw new Error(data.message || "Unable to create order");
      }

      const options: RazorpayOptions = {
        key: data.razorpay.keyId,
        amount: data.razorpay.amount,
        currency: data.razorpay.currency,
        order_id: data.razorpay.orderId,
        name: "MetaXchron",
        description: `Order ${data.orderCode}`,
        prefill: {
          name: user?.name || undefined,
          email: user?.email || undefined,
          contact: undefined
        },
        theme: {
          color: "#11b6d0"
        },
        handler: async (response) => {
          try {
            const verifyResponse = await fetch(`${API_BASE_URL}/trainer/verify-payment`, {
              method: "POST",
              credentials: "include",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                orderId: data.orderId,
                razorpayOrderId: response.razorpay_order_id,
                razorpayPaymentId: response.razorpay_payment_id,
                razorpaySignature: response.razorpay_signature
              })
            });
            const verifyData = await verifyResponse.json().catch(() => ({}));
            if (!verifyResponse.ok) {
              throw new Error(verifyData.message || "Payment verification failed");
            }
            clearCart();
            await loadOrders();
            setOrderError("");
          } catch (error) {
            setOrderError(error instanceof Error ? error.message : "Payment verification failed");
          } finally {
            setPlacingOrder(false);
          }
        },
        modal: {
          ondismiss: () => {
            setPlacingOrder(false);
          }
        }
      };

      const RazorpayCtor = window.Razorpay;
      if (!RazorpayCtor) {
        throw new Error("Razorpay failed to initialize. Please refresh and try again.");
      }
      const razorpay = new RazorpayCtor(options);
      razorpay.on("payment.failed", (response) => {
        setOrderError(response?.error?.description || "Payment failed");
        setPlacingOrder(false);
      });
      razorpay.open();
    } catch (error) {
      setOrderError(error instanceof Error ? error.message : "Unable to create order");
      setPlacingOrder(false);
    } finally {
      if (!window.Razorpay) {
        setPlacingOrder(false);
      }
    }
  };

  const renderProductCard = (product: Product, index: number) => {
    const price = Number(product.price) || 0;
    const suggested = Math.round(price * 1.35 * 100) / 100;
    const margin = Math.max(0, suggested - price);
    const marginPct = suggested ? Math.round((margin / suggested) * 100) : 0;
    const image = product.productImages?.[0]?.url;
    const tag = product.category?.name || "Featured";
    const accent = accentPalette[index % accentPalette.length];
    const cartEntry = items.find((entry) => entry.id === product.id);
    const lineTotal = cartEntry ? cartEntry.quantity * price : 0;

    return (
      <div key={product.id} className="relative overflow-hidden rounded-2xl border border-[var(--stroke)] bg-[var(--card)] p-4 shadow-sm backdrop-blur">
        <div className={`pointer-events-none absolute inset-0 rounded-2xl bg-gradient-to-br ${accent} opacity-40`} />
        <div className="relative">
          <div className="relative h-40 w-full overflow-hidden rounded-xl border border-[var(--stroke)] bg-[var(--card-alt)]">
            {image ? (
              <img src={image} alt={product.title} className="h-full w-full object-cover" />
            ) : (
              <div className="flex h-full items-center justify-center text-[10px] uppercase tracking-[0.3em] text-[var(--muted)]">
                No image
              </div>
            )}
            <span className="absolute left-2 top-2 rounded-full border border-[var(--stroke)] bg-[var(--card)] px-3 py-1 text-[10px] uppercase tracking-[0.3em] text-[var(--text)] backdrop-blur">
              {tag}
            </span>
          </div>
          <div className="mt-4 text-sm font-semibold">{product.title}</div>
          <div className="mt-1 text-xs text-[var(--muted)]">{product.description || "Premium partner supply"}</div>
          <div className="mt-3 space-y-1 text-xs text-[var(--muted)]">
            <div className="flex items-center justify-between">
              <span>Your Price</span>
              <span className="text-[color:var(--accent-primary)]">{formatCurrency(price)}</span>
            </div>
            <div className="flex items-center justify-between">
              <span>Suggested Retail</span>
              <span>{formatCurrency(suggested)}</span>
            </div>
            <div className="flex items-center justify-between">
              <span>Profit Margin</span>
              <span className="text-emerald-600">
                {formatCurrency(margin)} ({marginPct}%)
              </span>
            </div>
          </div>
          <div className="mt-4 space-y-2">
            {cartEntry ? (
              <>
                <div className="flex items-center justify-between rounded-xl border border-[var(--stroke)] bg-[var(--card-alt)] px-3 py-2 text-xs">
                  <span className="text-[10px] uppercase tracking-[0.3em] text-[var(--muted)]">In cart</span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => updateQuantity(product.id, cartEntry.quantity - 1)}
                      className="flex h-7 w-7 items-center justify-center rounded-lg border border-[var(--stroke)] bg-[var(--card)] text-xs"
                    >
                      -
                    </button>
                    <span className="text-sm font-semibold">{cartEntry.quantity}</span>
                    <button
                      type="button"
                      onClick={() => updateQuantity(product.id, cartEntry.quantity + 1)}
                      className="flex h-7 w-7 items-center justify-center rounded-lg border border-[var(--stroke)] bg-[var(--card)] text-xs"
                    >
                      +
                    </button>
                  </div>
                </div>
                <div className="flex items-center justify-between text-[11px] uppercase tracking-[0.3em] text-[var(--muted)]">
                  <span>Line total</span>
                  <span className="text-sm font-semibold text-[color:var(--accent-primary)]">
                    {formatCurrency(lineTotal)}
                  </span>
                </div>
              </>
            ) : (
              <button
                type="button"
                onClick={() =>
                  addItem({
                    id: product.id,
                    title: product.title,
                    price,
                    image,
                    category: product.category?.name
                  })
                }
                className="w-full rounded-xl border border-[var(--stroke)] bg-[color:var(--accent-primary)] px-3 py-2 text-[11px] font-semibold uppercase tracking-[0.3em] text-white"
              >
                Add to Cart
              </button>
            )}
          </div>
        </div>
      </div>
    );
  };

  const homeHighlights = [
    { title: "Rapid Restock", value: "24h", note: "Fulfillment SLA", accent: accentPalette[0] },
    { title: "Combo Offers", value: "3x", note: "Bundles Live", accent: accentPalette[1] },
    { title: "Best Deals", value: "18%", note: "Avg Margin", accent: accentPalette[2] },
    { title: "Premium Support", value: "VIP", note: "Priority lane", accent: accentPalette[3] }
  ];

  const handleHeroAction = (action?: string | null) => {
    if (!action) return;
    if (["home", "products", "combos", "deals", "cart", "orders"].includes(action)) {
      setActiveTab(action as TabKey);
      return;
    }
    if (/^https?:\/\//i.test(action)) {
      window.open(action, "_blank");
    }
  };

  const heroIndexSafe = heroSlides.length ? heroIndex % heroSlides.length : 0;

  return (
    <section className="mx-auto w-full max-w-[1440px] px-6 pb-16 pt-10">
      <div className="relative mt-6 overflow-hidden rounded-3xl border border-[var(--stroke)] bg-[linear-gradient(120deg,var(--accent-primary),#1d4ed8)] p-6 text-white shadow-[var(--shadow)] backdrop-blur">
        <div className="pointer-events-none absolute -left-10 -top-16 h-40 w-40 rounded-full bg-[radial-gradient(circle,#22d3ee_0%,transparent_70%)] opacity-40" />
        <div className="pointer-events-none absolute -bottom-20 right-10 h-48 w-48 rounded-full bg-[radial-gradient(circle,#f59e0b_0%,transparent_70%)] opacity-30" />
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,0.8fr)]">
          <div>
            {heroSettings.badge && (
              <div className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.3em] text-white/70">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-300" />
                {heroSettings.badge}
              </div>
            )}
            <div className="mt-4 text-sm text-white/70">Welcome, {user?.name || user?.accessId}</div>
            <div className="mt-2 text-3xl font-semibold">{heroSettings.title}</div>
            {heroSettings.subtitle && (
              <div className="mt-3 text-sm text-white/70">{heroSettings.subtitle}</div>
            )}
            <div className="mt-5 flex flex-wrap gap-3">
              {heroSettings.primaryLabel && (
                <button
                  type="button"
                  disabled={heroLoading}
                  onClick={() => handleHeroAction(heroSettings.primaryAction)}
                  className="rounded-xl border border-white/20 bg-white/20 px-4 py-2 text-[11px] font-semibold uppercase tracking-[0.3em] text-white transition hover:bg-white/30 disabled:opacity-60"
                >
                  {heroSettings.primaryLabel}
                </button>
              )}
              {heroSettings.secondaryLabel && (
                <button
                  type="button"
                  disabled={heroLoading}
                  onClick={() => handleHeroAction(heroSettings.secondaryAction)}
                  className="rounded-xl border border-white/20 px-4 py-2 text-[11px] font-semibold uppercase tracking-[0.3em] text-white/70 transition hover:text-white disabled:opacity-60"
                >
                  {heroSettings.secondaryLabel}
                </button>
              )}
            </div>
          </div>
          <div className="space-y-3">
            {heroSlides.length ? (
              <div
                className="relative h-56 w-full overflow-hidden rounded-2xl border border-white/20 bg-white/10"
                onMouseEnter={() => setHeroPaused(true)}
                onMouseLeave={() => setHeroPaused(false)}
              >
                {heroSlides.map((slide, index) => (
                  <img
                    key={`${slide.url}-${index}`}
                    src={slide.url}
                    alt={slide.alt || "Trainer hero"}
                    className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-700 ${
                      index === heroIndexSafe ? "opacity-100" : "opacity-0"
                    }`}
                  />
                ))}
                <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/60 via-black/10 to-transparent" />
                {heroSlides.length > 1 && (
                  <div className="absolute inset-x-4 bottom-3 flex items-center justify-between gap-3">
                    <button
                      type="button"
                      onClick={() =>
                        setHeroIndex((prev) => (prev - 1 + heroSlides.length) % heroSlides.length)
                      }
                      className="rounded-full border border-white/30 bg-white/15 px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.3em] text-white"
                    >
                      Prev
                    </button>
                    <div className="flex items-center gap-2">
                      {heroSlides.map((slide, index) => (
                        <button
                          key={`${slide.url}-dot-${index}`}
                          type="button"
                          onClick={() => setHeroIndex(index)}
                          aria-label={`Go to slide ${index + 1}`}
                          className={`h-2 w-2 rounded-full border border-white/60 transition ${
                            index === heroIndexSafe ? "bg-white" : "bg-white/30"
                          }`}
                        />
                      ))}
                    </div>
                    <button
                      type="button"
                      onClick={() => setHeroIndex((prev) => (prev + 1) % heroSlides.length)}
                      className="rounded-full border border-white/30 bg-white/15 px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.3em] text-white"
                    >
                      Next
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <div className="flex h-56 items-center justify-center rounded-2xl border border-white/20 bg-white/10 text-xs uppercase tracking-[0.3em] text-white/70">
                Add hero images in admin
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="mt-4 rounded-2xl border border-[var(--stroke)] bg-[var(--card)] px-4 py-3 shadow-[var(--shadow)] backdrop-blur">
        <div className="grid gap-3 md:grid-cols-6">
          {[
            { key: "home", label: "Home" },
            { key: "products", label: "Products" },
            { key: "combos", label: "Combo Offers" },
            { key: "deals", label: "Best Deals" },
            { key: "cart", label: `Cart (${cartCount})` },
            { key: "orders", label: "My Orders" }
          ].map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setActiveTab(tab.key as TabKey)}
              className={`group flex items-center justify-center gap-2 rounded-xl border border-[var(--stroke)] px-4 py-2 text-xs font-semibold uppercase tracking-[0.3em] transition ${
                activeTab === tab.key
                  ? `bg-gradient-to-r ${tabPalette[tab.key as TabKey].gradient} text-white shadow-lg`
                  : "bg-[var(--card-alt)] text-[var(--muted)] hover:text-[var(--text)]"
              }`}
            >
              <span className={`h-2 w-2 rounded-full ${tabPalette[tab.key as TabKey].dot}`} />
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {activeTab === "home" && (
        <div className="mt-6 space-y-8">
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
            {homeHighlights.map((card) => (
              <div
                key={card.title}
                className="relative overflow-hidden rounded-2xl border border-[var(--stroke)] bg-[var(--card)] p-4 shadow-sm backdrop-blur"
              >
                <div className={`pointer-events-none absolute inset-0 rounded-2xl bg-gradient-to-br ${card.accent} opacity-40`} />
                <div className="relative">
                  <div className="text-xs uppercase tracking-[0.3em] text-[var(--muted)]">{card.title}</div>
                  <div className="mt-3 text-2xl font-semibold">{card.value}</div>
                  <div className="mt-1 text-xs text-[var(--muted)]">{card.note}</div>
                </div>
              </div>
            ))}
          </div>

          <div className="rounded-3xl border border-[var(--stroke)] bg-[var(--card)] p-6 shadow-[var(--shadow)] backdrop-blur">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h3 className="text-lg font-semibold">
                  <span className="bg-gradient-to-r from-emerald-400 via-cyan-400 to-blue-500 bg-clip-text text-transparent">
                    Products
                  </span>
                </h3>
                <p className="mt-1 text-xs text-[var(--muted)]">Your full catalog in one view.</p>
              </div>
              <button
                type="button"
                onClick={() => setActiveTab("products")}
                className="rounded-xl border border-[var(--stroke)] bg-[var(--card-alt)] px-3 py-2 text-[10px] font-semibold uppercase tracking-[0.3em] text-[var(--muted)]"
              >
                View All
              </button>
            </div>
            <div className="mt-5 grid gap-6 md:grid-cols-2 xl:grid-cols-3">
              {loadingCatalog ? (
                <div className="rounded-2xl border border-dashed border-[var(--stroke)] bg-[var(--card-alt)] px-4 py-6 text-sm text-[var(--muted)]">
                  Loading catalog...
                </div>
              ) : catalogError ? (
                <div className="rounded-2xl border border-dashed border-[var(--stroke)] bg-[var(--card-alt)] px-4 py-6 text-sm text-[var(--muted)]">
                  {catalogError}
                </div>
              ) : featuredProducts.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-[var(--stroke)] bg-[var(--card-alt)] px-4 py-6 text-sm text-[var(--muted)]">
                  No products available.
                </div>
              ) : (
                featuredProducts.map(renderProductCard)
              )}
            </div>
          </div>

          <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
            <div className="rounded-3xl border border-[var(--stroke)] bg-[var(--card)] p-6 shadow-[var(--shadow)] backdrop-blur">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h3 className="text-lg font-semibold">
                    <span className="bg-gradient-to-r from-fuchsia-400 via-rose-400 to-amber-300 bg-clip-text text-transparent">
                      Combo Offers
                    </span>
                  </h3>
                  <p className="mt-1 text-xs text-[var(--muted)]">Bundles built for bulk savings.</p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab("combos")}
                  className="rounded-xl border border-[var(--stroke)] bg-[var(--card-alt)] px-3 py-2 text-[10px] font-semibold uppercase tracking-[0.3em] text-[var(--muted)]"
                >
                  Explore
                </button>
              </div>
              <div className="mt-5 grid gap-4">
                {loadingCatalog ? (
                  <div className="rounded-2xl border border-dashed border-[var(--stroke)] bg-[var(--card-alt)] px-4 py-6 text-sm text-[var(--muted)]">
                    Loading combo offers...
                  </div>
                ) : catalogError ? (
                  <div className="rounded-2xl border border-dashed border-[var(--stroke)] bg-[var(--card-alt)] px-4 py-6 text-sm text-[var(--muted)]">
                    {catalogError}
                  </div>
                ) : featuredCombos.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-[var(--stroke)] bg-[var(--card-alt)] px-4 py-6 text-sm text-[var(--muted)]">
                    No combo offers yet.
                  </div>
                ) : (
                  featuredCombos.map(renderProductCard)
                )}
              </div>
            </div>

            <div className="rounded-3xl border border-[var(--stroke)] bg-[var(--card)] p-6 shadow-[var(--shadow)] backdrop-blur">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h3 className="text-lg font-semibold">
                    <span className="bg-gradient-to-r from-amber-400 via-orange-400 to-red-400 bg-clip-text text-transparent">
                      Best Deals
                    </span>
                  </h3>
                  <p className="mt-1 text-xs text-[var(--muted)]">Limited-time price drops.</p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab("deals")}
                  className="rounded-xl border border-[var(--stroke)] bg-[var(--card-alt)] px-3 py-2 text-[10px] font-semibold uppercase tracking-[0.3em] text-[var(--muted)]"
                >
                  View Deals
                </button>
              </div>
              <div className="mt-5 grid gap-4">
                {loadingCatalog ? (
                  <div className="rounded-2xl border border-dashed border-[var(--stroke)] bg-[var(--card-alt)] px-4 py-6 text-sm text-[var(--muted)]">
                    Loading deals...
                  </div>
                ) : catalogError ? (
                  <div className="rounded-2xl border border-dashed border-[var(--stroke)] bg-[var(--card-alt)] px-4 py-6 text-sm text-[var(--muted)]">
                    {catalogError}
                  </div>
                ) : featuredDeals.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-[var(--stroke)] bg-[var(--card-alt)] px-4 py-6 text-sm text-[var(--muted)]">
                    No deals right now.
                  </div>
                ) : (
                  featuredDeals.map(renderProductCard)
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {(activeTab === "products" || activeTab === "combos" || activeTab === "deals") && (
        <div className="mt-4 rounded-2xl border border-[var(--stroke)] bg-[var(--card)] p-4 backdrop-blur">
          <div className="grid gap-3 md:grid-cols-2">
            <div>
              <div className="text-xs uppercase tracking-[0.3em] text-[var(--muted)]">Search Products</div>
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search products..."
                className="mt-2 w-full rounded-xl border border-[var(--stroke)] bg-[var(--card-alt)] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <div className="text-xs uppercase tracking-[0.3em] text-[var(--muted)]">Category</div>
              <select
                value={categoryFilter}
                onChange={(event) => setCategoryFilter(event.target.value)}
                className="mt-2 w-full rounded-xl border border-[var(--stroke)] bg-[var(--card-alt)] px-3 py-2 text-sm"
              >
                <option value="all">All Categories</option>
                {catalogMeta.categories.map((category) => (
                  <option key={category.slug} value={category.slug}>
                    {category.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>
      )}

      {(activeTab === "products" || activeTab === "combos" || activeTab === "deals") && (
        <div className="mt-6 grid gap-6 md:grid-cols-2 xl:grid-cols-3">
          {loadingCatalog ? (
            <div className="rounded-2xl border border-dashed border-[var(--stroke)] bg-[var(--card-alt)] px-4 py-6 text-sm text-[var(--muted)]">
              Loading catalog...
            </div>
          ) : catalogError ? (
            <div className="rounded-2xl border border-dashed border-[var(--stroke)] bg-[var(--card-alt)] px-4 py-6 text-sm text-[var(--muted)]">
              {catalogError}
            </div>
          ) : filteredProducts.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[var(--stroke)] bg-[var(--card-alt)] px-4 py-6 text-sm text-[var(--muted)]">
              No products match your filter.
            </div>
          ) : (
            filteredProducts.map(renderProductCard)
          )}
        </div>
      )}

      {activeTab === "cart" && (
        <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
          <div className="rounded-3xl border border-[var(--stroke)] bg-[var(--card)] p-6 shadow-[var(--shadow)] backdrop-blur">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <h3 className="text-lg font-semibold">Cart Overview</h3>
                <p className="mt-1 text-xs text-[var(--muted)]">Review line items, adjust quantities, and confirm totals.</p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full border border-[var(--stroke)] bg-[var(--card-alt)] px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.3em] text-[var(--muted)]">
                  {cartCount} units
                </span>
                <button
                  type="button"
                  onClick={() => setActiveTab("products")}
                  className="rounded-full border border-[var(--stroke)] bg-[var(--card-alt)] px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.3em] text-[var(--muted)]"
                >
                  Add more
                </button>
              </div>
            </div>
            <div className="mt-5 space-y-4">
              {items.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-[var(--stroke)] bg-[var(--card-alt)] px-4 py-6 text-sm text-[var(--muted)]">
                  Your cart is empty. Add products to create a new order.
                </div>
              ) : (
                items.map((item, index) => {
                  const accent = accentPalette[index % accentPalette.length];
                  return (
                    <div
                      key={item.id}
                      className="group relative overflow-hidden rounded-2xl border border-[var(--stroke)] bg-[var(--card-alt)] p-4 backdrop-blur"
                    >
                      <div className={`pointer-events-none absolute inset-0 rounded-2xl bg-gradient-to-br ${accent} opacity-20`} />
                      <div className="relative flex flex-wrap items-center gap-4">
                        <div className="relative h-20 w-20 overflow-hidden rounded-xl border border-[var(--stroke)] bg-[var(--card)]">
                          {item.image ? (
                            <img src={item.image} alt={item.title} className="h-full w-full object-cover" />
                          ) : (
                            <div className="flex h-full items-center justify-center text-[10px] uppercase tracking-[0.3em] text-[var(--muted)]">
                              No image
                            </div>
                          )}
                          {item.category && (
                            <span className="absolute bottom-1 left-1 rounded-full border border-[var(--stroke)] bg-[var(--card)] px-2 py-0.5 text-[9px] uppercase tracking-[0.3em] text-[var(--muted)]">
                              {item.category}
                            </span>
                          )}
                        </div>
                        <div className="min-w-[180px] flex-1">
                          <div className="text-sm font-semibold">{item.title}</div>
                          <div className="mt-1 text-xs text-[var(--muted)]">
                            Unit price: {formatCurrency(item.price)}
                          </div>
                        </div>
                        <div className="flex items-center gap-2 rounded-xl border border-[var(--stroke)] bg-[var(--card)] px-3 py-2">
                          <button
                            type="button"
                            onClick={() => updateQuantity(item.id, item.quantity - 1)}
                            className="flex h-7 w-7 items-center justify-center rounded-lg border border-[var(--stroke)] bg-[var(--card-alt)] text-xs"
                          >
                            -
                          </button>
                          <span className="text-sm font-semibold">{item.quantity}</span>
                          <button
                            type="button"
                            onClick={() => updateQuantity(item.id, item.quantity + 1)}
                            className="flex h-7 w-7 items-center justify-center rounded-lg border border-[var(--stroke)] bg-[var(--card-alt)] text-xs"
                          >
                            +
                          </button>
                        </div>
                        <div className="min-w-[120px] text-right">
                          <div className="text-[10px] uppercase tracking-[0.3em] text-[var(--muted)]">Line total</div>
                          <div className="text-sm font-semibold">{formatCurrency(item.price * item.quantity)}</div>
                        </div>
                        <button
                          type="button"
                          onClick={() => removeItem(item.id)}
                          className="rounded-full border border-[var(--stroke)] bg-[var(--card)] px-3 py-1 text-[10px] uppercase tracking-[0.3em] text-[var(--muted)]"
                        >
                          Remove
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          <div className="space-y-4 lg:sticky lg:top-6">
            <div className="rounded-3xl border border-[var(--stroke)] bg-[var(--card)] p-6 shadow-[var(--shadow)] backdrop-blur">
              <h3 className="text-lg font-semibold">Order Summary</h3>
              <div className="mt-4 space-y-2 text-sm">
                <div className="flex items-center justify-between">
                  <span>Subtotal</span>
                  <span className="font-semibold">{formatCurrency(cartTotal)}</span>
                </div>
                <div className="flex items-center justify-between text-xs text-[var(--muted)]">
                  <span>Estimated shipping</span>
                  <span>Calculated at checkout</span>
                </div>
                <div className="flex items-center justify-between text-xs text-[var(--muted)]">
                  <span>Tax</span>
                  <span>Included</span>
                </div>
              </div>
              <div className="mt-4 rounded-2xl border border-[var(--stroke)] bg-[var(--card-alt)] px-4 py-3">
                <div className="text-[10px] uppercase tracking-[0.3em] text-[var(--muted)]">Total payable</div>
                <div className="mt-2 text-2xl font-semibold">{formatCurrency(cartTotal)}</div>
              </div>
              {orderError && <div className="mt-3 text-xs text-red-400">{orderError}</div>}
              <button
                type="button"
                onClick={placeOrder}
                disabled={placingOrder || items.length === 0}
                className="mt-4 w-full rounded-xl border border-[var(--stroke)] bg-[color:var(--accent-primary)] px-4 py-2 text-[11px] font-semibold uppercase tracking-[0.3em] text-white disabled:cursor-not-allowed disabled:opacity-60"
              >
                {placingOrder ? "Processing..." : "Proceed to Payment"}
              </button>
              <button
                type="button"
                onClick={clearCart}
                className="mt-3 w-full rounded-xl border border-[var(--stroke)] px-4 py-2 text-[11px] font-semibold uppercase tracking-[0.3em] text-[var(--muted)]"
              >
                Clear Cart
              </button>
            </div>

            <div className="rounded-3xl border border-[var(--stroke)] bg-[var(--card)] p-6 shadow-[var(--shadow)] backdrop-blur">
              <div className="text-xs uppercase tracking-[0.3em] text-[var(--muted)]">Secure checkout</div>
              <p className="mt-2 text-sm text-[var(--muted)]">
                Payments are processed via Razorpay with encrypted card handling and bank-grade security.
              </p>
              <div className="mt-4 space-y-2 text-xs text-[var(--muted)]">
                <div className="flex items-center justify-between">
                  <span>Payment provider</span>
                  <span className="font-semibold text-[var(--text)]">Razorpay</span>
                </div>
                <div className="flex items-center justify-between">
                  <span>Settlement</span>
                  <span>Instant confirmation</span>
                </div>
                <div className="flex items-center justify-between">
                  <span>Support</span>
                  <span>Priority channel</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {activeTab === "orders" && (
        <div className="mt-6 rounded-3xl border border-[var(--stroke)] bg-[var(--card)] p-6 shadow-[var(--shadow)] backdrop-blur">
          <div className="flex items-center justify-between">
            <h3 className="text-lg font-semibold">My Orders</h3>
            <span className="text-xs uppercase tracking-[0.3em] text-[var(--muted)]">{orders.length} total</span>
          </div>
          <div className="mt-4 space-y-3">
            {orders.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-[var(--stroke)] bg-[var(--card-alt)] px-4 py-6 text-sm text-[var(--muted)]">
                No orders yet.
              </div>
            ) : (
              orders.map((order) => {
                const itemsList = parseItems(order.items_json);
                return (
                  <div key={order.id} className="rounded-2xl border border-[var(--stroke)] bg-[var(--card-alt)] p-4 backdrop-blur">
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div>
                        <div className="text-xs uppercase tracking-[0.3em] text-[var(--muted)]">{order.order_code}</div>
                        <div className="mt-1 text-sm font-semibold">Status: {order.status}</div>
                        <div className="mt-2 text-xs text-[var(--muted)]">Payment: {order.payment_status}</div>
                        <div className="mt-3 space-y-1 text-xs text-[var(--muted)]">
                          {itemsList.length ? (
                            itemsList.map((item) => (
                              <div key={`${order.id}-${item.productId}`}>
                                {item.title || "Item"} • {item.quantity} × {formatCurrency(item.price)}
                              </div>
                            ))
                          ) : (
                            <div>No items recorded</div>
                          )}
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="text-sm font-semibold">{formatCurrency(order.amount)}</div>
                        <div className="mt-2 text-xs text-[var(--muted)]">{formatShortDate(order.created_at)}</div>
                        <button
                          type="button"
                          className="mt-3 rounded-xl border border-[var(--stroke)] bg-[var(--card)] px-3 py-2 text-[10px] uppercase tracking-[0.3em] text-[var(--muted)]"
                        >
                          View Details
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}
    </section>
  );
};
