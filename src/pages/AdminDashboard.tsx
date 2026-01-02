import { useEffect, useMemo, useRef, useState } from "react";

type Overview = {
  stats: {
    trainers: number;
    members: number;
    staff: number;
    suspended: number;
  };
  attention: {
    id: number;
    name: string;
    email: string;
    trainerAccessId?: string;
    lastCheckin?: string;
    nextReview?: string;
    reason: string;
  }[];
};

type Analytics = {
  totals: {
    daily: number;
    weekly: number;
    monthly: number;
    total: number;
  };
  sources: {
    subscriptions: number;
    merchandise: number;
  };
  byRole: Record<string, number>;
  series: { label: string; value: number }[];
};

type UserRow = {
  id: number;
  role: "TRAINER" | "MEMBER" | "STAFF";
  name?: string;
  email?: string;
  status?: string;
  accessId?: string;
  trainerAccessId?: string;
  gymName?: string;
  phone?: string;
  createdAt?: string;
};

type OrderRow = {
  id: number;
  order_code: string;
  trainer_access_id?: string;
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

type EcomCategory = {
  id: number;
  name: string;
  slug: string;
};

type EcomProductImage = {
  id: number;
  url: string;
};

type EcomProduct = {
  id: number;
  title: string;
  description?: string;
  price: number;
  stock: number;
  active: boolean;
  categoryId?: number | null;
  category?: EcomCategory | null;
  productImages?: EcomProductImage[];
};

type UploadResponse = {
  uploadUrl: string;
  imageUrl: string;
};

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
  slides?: { url: string; alt?: string }[];
};

type PanelKey = "overview" | "users" | "orders" | "analytics" | "inventory" | "hero";

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || "http://localhost:4010/api";

const fetchJson = async <T,>(path: string, options?: RequestInit): Promise<T> => {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    ...options
  });
  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw new Error(data.message || "Request failed");
  }
  return response.json();
};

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

const formatCurrency = (value: number) => `₹${Number(value || 0).toLocaleString("en-IN")}`;

const formatShortDate = (value?: string) => {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
};

const formatRelative = (value?: string) => {
  if (!value) return "Recently";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Recently";
  const diff = date.getTime() - Date.now();
  const days = Math.round(Math.abs(diff) / (1000 * 60 * 60 * 24));
  if (days === 0) return "Today";
  return diff > 0 ? `In ${days} days` : `${days} days ago`;
};

const statusTone = (status: string) => {
  const base = "rounded-full border border-[var(--stroke)] px-2 py-1 text-[10px] uppercase tracking-[0.3em]";
  if (status === "PAID" || status === "DELIVERED" || status === "ACTIVE") {
    return `${base} text-emerald-600 bg-emerald-500/10 dark:text-emerald-300`;
  }
  if (status === "SHIPPED" || status === "PROCESSING") {
    return `${base} text-blue-600 bg-blue-500/10 dark:text-blue-300`;
  }
  if (status === "CANCELLED" || status === "FAILED" || status === "SUSPENDED") {
    return `${base} text-red-600 bg-red-500/10 dark:text-red-300`;
  }
  return `${base} text-amber-600 bg-amber-500/10 dark:text-amber-300`;
};

const emptyProductForm = {
  id: null as number | null,
  title: "",
  description: "",
  price: "",
  stock: "",
  categoryId: "",
  active: true
};

const heroActionOptions = [
  { value: "home", label: "Home" },
  { value: "products", label: "Products" },
  { value: "combos", label: "Combo Offers" },
  { value: "deals", label: "Best Deals" },
  { value: "cart", label: "Cart" },
  { value: "orders", label: "My Orders" }
];

export const AdminDashboard = () => {
  const [activePanel, setActivePanel] = useState<PanelKey>("overview");
  const [overview, setOverview] = useState<Overview>({
    stats: { trainers: 0, members: 0, staff: 0, suspended: 0 },
    attention: []
  });
  const [analytics, setAnalytics] = useState<Analytics>({
    totals: { daily: 0, weekly: 0, monthly: 0, total: 0 },
    sources: { subscriptions: 0, merchandise: 0 },
    byRole: {},
    series: []
  });
  const [orders, setOrders] = useState<OrderRow[]>([]);
  const [allUsers, setAllUsers] = useState<UserRow[]>([]);
  const [filters, setFilters] = useState({ role: "all", status: "all", query: "" });
  const [createForm, setCreateForm] = useState({ role: "MEMBER", name: "", email: "", trainerAccessId: "" });
  const [assignments, setAssignments] = useState<Record<number, string>>({});
  const [inventoryTotal, setInventoryTotal] = useState(0);
  const [lowStockCount, setLowStockCount] = useState(0);
  const [products, setProducts] = useState<EcomProduct[]>([]);
  const [categories, setCategories] = useState<EcomCategory[]>([]);
  const [productQuery, setProductQuery] = useState("");
  const [productForm, setProductForm] = useState({ ...emptyProductForm });
  const [productImages, setProductImages] = useState<string[]>([]);
  const [uploading, setUploading] = useState(false);
  const [productError, setProductError] = useState("");
  const [productNotice, setProductNotice] = useState("");
  const [orderQuery, setOrderQuery] = useState("");
  const [heroSettings, setHeroSettings] = useState<HeroSettings>({
    badge: "Trainer Portal",
    title: "Partner Commerce Suite",
    subtitle: "Wholesale access, priority fulfillment, and pricing tiers for your best clients.",
    primaryLabel: "Browse Products",
    primaryAction: "products",
    secondaryLabel: "View Deals",
    secondaryAction: "deals",
    imageUrl: "",
    imageAlt: "Trainer hero",
    slides: []
  });
  const [heroNotice, setHeroNotice] = useState("");
  const [heroError, setHeroError] = useState("");
  const createUserRef = useRef<HTMLDivElement | null>(null);
  const productFormRef = useRef<HTMLDivElement | null>(null);
  const heroFormRef = useRef<HTMLDivElement | null>(null);

  const comboCategoryId = useMemo(() => {
    const found = categories.find((category) => /combo|bundle/i.test(category.slug) || /combo|bundle/i.test(category.name));
    return found?.id ? String(found.id) : "";
  }, [categories]);

  const dealCategoryId = useMemo(() => {
    const found = categories.find((category) => /deal|offer|sale|hot/i.test(category.slug) || /deal|offer|sale|hot/i.test(category.name));
    return found?.id ? String(found.id) : "";
  }, [categories]);

  const productType = useMemo(() => {
    if (productForm.categoryId && productForm.categoryId === comboCategoryId) return "combo";
    if (productForm.categoryId && productForm.categoryId === dealCategoryId) return "deal";
    return "standard";
  }, [comboCategoryId, dealCategoryId, productForm.categoryId]);

  const maxSeries = useMemo(() => {
    return Math.max(1, ...analytics.series.map((point) => point.value));
  }, [analytics.series]);

  const revenueLine = useMemo(() => {
    if (!analytics.series.length) return "";
    const totalPoints = analytics.series.length - 1 || 1;
    return analytics.series
      .map((point, index) => {
        const x = (index / totalPoints) * 100;
        const y = 100 - (point.value / maxSeries) * 100;
        return `${x},${y}`;
      })
      .join(" ");
  }, [analytics.series, maxSeries]);

  const pendingOrders = useMemo(() => {
    return orders.filter((order) => order.status === "PENDING" || order.payment_status === "CREATED").length;
  }, [orders]);

  const recentOrders = useMemo(() => orders.slice(0, 3), [orders]);

  const attentionList = useMemo(() => overview.attention.slice(0, 2), [overview.attention]);

  const revenueTrend = useMemo(() => {
    if (!analytics.totals.monthly) return "Monthly";
    const weeklyAvg = analytics.totals.monthly / 4;
    if (!weeklyAvg) return "Monthly";
    const delta = ((analytics.totals.weekly - weeklyAvg) / weeklyAvg) * 100;
    const sign = delta >= 0 ? "+" : "";
    return `${sign}${delta.toFixed(1)}%`;
  }, [analytics.totals.monthly, analytics.totals.weekly]);

  const filteredProducts = useMemo(() => {
    if (!productQuery.trim()) return products;
    const needle = productQuery.toLowerCase();
    return products.filter((product) => product.title.toLowerCase().includes(needle));
  }, [productQuery, products]);

  const filteredUsers = useMemo(() => {
    const query = filters.query.trim().toLowerCase();
    return allUsers.filter((userRow) => {
      if (filters.role !== "all" && userRow.role.toLowerCase() !== filters.role) return false;
      if (filters.status !== "all" && (userRow.status || "ACTIVE") !== filters.status) return false;
      if (!query) return true;
      const haystack = `${userRow.name || ""} ${userRow.email || ""} ${userRow.accessId || ""}`.toLowerCase();
      return haystack.includes(query);
    });
  }, [allUsers, filters]);

  const userSummary = useMemo(() => {
    const active = allUsers.filter((userRow) => (userRow.status || "ACTIVE") === "ACTIVE").length;
    const suspended = allUsers.filter((userRow) => userRow.status === "SUSPENDED").length;
    return {
      total: allUsers.length,
      active,
      pending: 0,
      suspended
    };
  }, [allUsers]);

  const orderSummary = useMemo(() => {
    return {
      total: orders.length,
      pending: orders.filter((order) => order.status === "PENDING").length,
      processing: orders.filter((order) => order.status === "PENDING" && order.payment_status === "PAID").length,
      shipped: orders.filter((order) => order.status === "SHIPPED").length,
      delivered: orders.filter((order) => order.status === "DELIVERED").length
    };
  }, [orders]);

  const filteredOrders = useMemo(() => {
    const query = orderQuery.trim().toLowerCase();
    if (!query) return orders;
    return orders.filter((order) => {
      const items = parseItems(order.items_json);
      const itemMatch = items.some((item) => (item.title || "").toLowerCase().includes(query));
      const trainerMatch = (order.trainer_access_id || "").toLowerCase().includes(query);
      const codeMatch = order.order_code.toLowerCase().includes(query);
      return itemMatch || trainerMatch || codeMatch;
    });
  }, [orderQuery, orders]);

  const trainerOrderStats = useMemo(() => {
    const map = new Map<string, { orders: number; total: number }>();
    orders.forEach((order) => {
      const key = order.trainer_access_id || "Unknown";
      const existing = map.get(key) || { orders: 0, total: 0 };
      existing.orders += 1;
      existing.total += Number(order.amount || 0);
      map.set(key, existing);
    });
    return map;
  }, [orders]);

  const topPartners = useMemo(() => {
    return Array.from(trainerOrderStats.entries())
      .map(([name, stats]) => ({ name, ...stats }))
      .sort((a, b) => b.total - a.total)
      .slice(0, 4);
  }, [trainerOrderStats]);

  const categoryStats = useMemo(() => {
    const map = new Map<string, number>();
    products.forEach((product) => {
      const name = product.category?.name || "Uncategorized";
      map.set(name, (map.get(name) || 0) + 1);
    });
    const total = Math.max(1, products.length);
    return Array.from(map.entries())
      .map(([name, count]) => ({ name, count, percent: Math.round((count / total) * 100) }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 5);
  }, [products]);

  const avgOrderValue = useMemo(() => {
    if (!orders.length) return 0;
    return analytics.totals.total / orders.length;
  }, [analytics.totals.total, orders.length]);

  const loadUsers = async () => {
    try {
      const data = await fetchJson<{ users: UserRow[] }>("/admin/users");
      setAllUsers(data.users || []);
    } catch (error) {
      setAllUsers([]);
    }
  };

  const loadProducts = async () => {
    try {
      const data = await fetchJson<EcomProduct[]>("/ecom/products");
      setProducts(data || []);
      setInventoryTotal(data?.length || 0);
      const lowStock = Array.isArray(data)
        ? data.filter((product) => Number(product.stock || 0) > 0 && Number(product.stock || 0) <= 5).length
        : 0;
      setLowStockCount(lowStock);
    } catch (error) {
      setProductError(error instanceof Error ? error.message : "Unable to load products");
      setProducts([]);
      setInventoryTotal(0);
      setLowStockCount(0);
    }
  };

  const loadCategories = async () => {
    try {
      const data = await fetchJson<EcomCategory[]>("/ecom/categories");
      setCategories(data || []);
    } catch (error) {
      setProductError(error instanceof Error ? error.message : "Unable to load categories");
      setCategories([]);
    }
  };

  const loadHero = async () => {
    try {
      const data = await fetchJson<HeroSettings>("/admin/hero");
      setHeroSettings((prev) => ({
        ...prev,
        ...data,
        slides: Array.isArray(data.slides) ? data.slides : prev.slides
      }));
    } catch (error) {
      setHeroError(error instanceof Error ? error.message : "Unable to load hero settings");
    }
  };

  useEffect(() => {
    const load = async () => {
      const [overviewData, analyticsData, ordersData] = await Promise.all([
        fetchJson<Overview>("/admin/overview"),
        fetchJson<Analytics>("/admin/analytics"),
        fetchJson<{ orders: OrderRow[] }>("/admin/orders")
      ]);
      setOverview(overviewData);
      setAnalytics(analyticsData);
      setOrders(ordersData.orders || []);
    };
    load();
  }, []);

  useEffect(() => {
    loadUsers();
    loadProducts();
    loadCategories();
    loadHero();
  }, []);

  const createUser = async () => {
    await fetchJson("/admin/users", {
      method: "POST",
      body: JSON.stringify({
        role: createForm.role,
        name: createForm.name,
        email: createForm.email,
        trainerAccessId: createForm.trainerAccessId || undefined
      })
    });
    setCreateForm({ role: "MEMBER", name: "", email: "", trainerAccessId: "" });
    await loadUsers();
  };

  const updateStatus = async (row: UserRow, status: string) => {
    await fetchJson(`/admin/users/${row.id}`, {
      method: "PATCH",
      body: JSON.stringify({ role: row.role, status })
    });
    await loadUsers();
  };

  const assignTrainer = async (memberId: number) => {
    const trainerAccessId = assignments[memberId];
    if (!trainerAccessId) return;
    await fetchJson("/admin/assign-trainer", {
      method: "POST",
      body: JSON.stringify({ memberId, trainerAccessId })
    });
    setAssignments((prev) => ({ ...prev, [memberId]: "" }));
    await loadUsers();
  };

  const renderItemsPreview = (order: OrderRow) => {
    const items = parseItems(order.items_json);
    if (!items.length) {
      return order.item_count ? `${order.item_count} items` : "—";
    }
    const preview = items
      .slice(0, 2)
      .map((item) => `${item.title || "Item"} x${item.quantity}`)
      .join(", ");
    const suffix = items.length > 2 ? ` +${items.length - 2} more` : "";
    return `${preview}${suffix}`;
  };

  const resetProductForm = (clearNotice = true) => {
    setProductForm({ ...emptyProductForm });
    setProductImages([]);
    setProductError("");
    if (clearNotice) {
      setProductNotice("");
    }
  };

  const handleUpload = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setUploading(true);
    setProductError("");
    setProductNotice("");
    try {
      const uploaded: string[] = [];
      for (const file of Array.from(files)) {
        if (!file.type.startsWith("image/")) continue;
        const { uploadUrl, imageUrl } = await fetchJson<UploadResponse>("/ecom/upload-url", {
          method: "POST",
          body: JSON.stringify({ fileType: file.type })
        });
        const uploadResponse = await fetch(uploadUrl, {
          method: "PUT",
          headers: { "Content-Type": file.type },
          body: file
        });
        if (!uploadResponse.ok) {
          throw new Error("Failed to upload image to R2");
        }
        uploaded.push(imageUrl);
      }
      setProductImages((prev) => [...prev, ...uploaded]);
      if (uploaded.length) {
        setProductNotice("Images uploaded to R2.");
      }
    } catch (error) {
      setProductError(error instanceof Error ? error.message : "Image upload failed");
    } finally {
      setUploading(false);
    }
  };

  const saveProduct = async () => {
    setProductError("");
    setProductNotice("");
    if (!productForm.title.trim() || !productForm.price) {
      setProductError("Title and price are required.");
      return;
    }
    const payload = {
      title: productForm.title.trim(),
      description: productForm.description || undefined,
      price: Number(productForm.price),
      stock: productForm.stock ? Number(productForm.stock) : 0,
      categoryId: productForm.categoryId ? Number(productForm.categoryId) : undefined,
      active: productForm.active,
      images: productImages
    };

    if (productForm.id) {
      await fetchJson(`/ecom/products/${productForm.id}`, {
        method: "PUT",
        body: JSON.stringify(payload)
      });
      resetProductForm(false);
      setProductNotice("Product updated successfully.");
    } else {
      await fetchJson("/ecom/products", {
        method: "POST",
        body: JSON.stringify(payload)
      });
      resetProductForm(false);
      setProductNotice("Product created successfully.");
    }
    await loadProducts();
  };

  const saveHero = async () => {
    setHeroError("");
    setHeroNotice("");
    if (!heroSettings.title?.trim()) {
      setHeroError("Hero title is required.");
      return;
    }
    try {
      const payload = {
        badge: heroSettings.badge || "",
        title: heroSettings.title.trim(),
        subtitle: heroSettings.subtitle || "",
        primaryLabel: heroSettings.primaryLabel || "",
        primaryAction: heroSettings.primaryAction || "",
        secondaryLabel: heroSettings.secondaryLabel || "",
        secondaryAction: heroSettings.secondaryAction || "",
        imageUrl: heroSettings.imageUrl || "",
        imageAlt: heroSettings.imageAlt || "",
        slides: heroSettings.slides || []
      };
      await fetchJson("/admin/hero", {
        method: "PUT",
        body: JSON.stringify(payload)
      });
      setHeroNotice("Hero updated successfully.");
      await loadHero();
    } catch (error) {
      setHeroError(error instanceof Error ? error.message : "Unable to update hero");
    }
  };

  const addHeroSlide = () => {
    setHeroSettings((prev) => ({
      ...prev,
      slides: [...(prev.slides || []), { url: "", alt: "" }]
    }));
  };

  const updateHeroSlide = (index: number, field: "url" | "alt", value: string) => {
    setHeroSettings((prev) => {
      const nextSlides = [...(prev.slides || [])];
      const existing = nextSlides[index] || { url: "", alt: "" };
      nextSlides[index] = { ...existing, [field]: value };
      return { ...prev, slides: nextSlides };
    });
  };

  const removeHeroSlide = (index: number) => {
    setHeroSettings((prev) => ({
      ...prev,
      slides: (prev.slides || []).filter((_, idx) => idx !== index)
    }));
  };

  const startEdit = (product: EcomProduct) => {
    setProductForm({
      id: product.id,
      title: product.title,
      description: product.description || "",
      price: String(product.price ?? ""),
      stock: String(product.stock ?? ""),
      categoryId: product.category?.id ? String(product.category.id) : product.categoryId ? String(product.categoryId) : "",
      active: product.active ?? true
    });
    setProductImages(product.productImages?.map((image) => image.url) || []);
    setProductNotice("");
    setProductError("");
    productFormRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const deleteProduct = async (product: EcomProduct) => {
    const confirmed = window.confirm(`Delete ${product.title}? This removes images from storage.`);
    if (!confirmed) return;
    await fetchJson(`/ecom/products/${product.id}`, { method: "DELETE" });
    await loadProducts();
  };

  const exportOrders = () => {
    if (!orders.length) return;
    const rows = [
      ["Order Code", "Trainer", "Amount", "Currency", "Status", "Payment Status", "Created At", "Items"],
      ...orders.map((order) => {
        const items = parseItems(order.items_json)
          .map((item) => `${item.title || "Item"} x${item.quantity}`)
          .join(" | ");
        return [
          order.order_code,
          order.trainer_access_id || "",
          String(order.amount),
          order.currency,
          order.status,
          order.payment_status,
          order.created_at,
          items
        ];
      })
    ];
    const csv = rows
      .map((row) =>
        row
          .map((cell) => {
            const value = String(cell ?? "");
            if (value.includes(",") || value.includes("\"") || value.includes("\n")) {
              return `"${value.replace(/\"/g, "\"\"")}"`;
            }
            return value;
          })
          .join(",")
      )
      .join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `orders-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const panelConfig: Record<Exclude<PanelKey, "overview">, { title: string; subtitle: string; action?: string }> = {
    users: {
      title: "User Management",
      subtitle: "Manage gym owners and certified trainers",
      action: "Add New User"
    },
    orders: {
      title: "Order Management",
      subtitle: "Track and manage all distribution orders",
      action: "Export Orders"
    },
    analytics: {
      title: "Analytics & Insights",
      subtitle: "Track performance and monitor distribution trends"
    },
    inventory: {
      title: "Inventory Management",
      subtitle: "Build and maintain your product catalog",
      action: "Add New Product"
    },
    hero: {
      title: "Trainer Hero",
      subtitle: "Update the hero content shown on the trainer landing page",
      action: "Edit Hero"
    }
  };
  const activeConfig =
    activePanel === "overview" ? null : panelConfig[activePanel as Exclude<PanelKey, "overview">];
  const heroSlides = heroSettings.slides || [];
  const heroPreviewSlide =
    heroSlides.find((slide) => slide.url) ||
    (heroSettings.imageUrl ? { url: heroSettings.imageUrl, alt: heroSettings.imageAlt } : null);

  const handlePanelAction = () => {
    if (activePanel === "users") {
      createUserRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
    if (activePanel === "inventory") {
      resetProductForm(true);
      productFormRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
    if (activePanel === "orders") {
      exportOrders();
    }
    if (activePanel === "hero") {
      heroFormRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  return (
    <section className="mx-auto w-full max-w-6xl px-6 pb-16 pt-10">
      {activePanel === "overview" ? (
        <div>
          <div className="mt-6">
            <h2 className="text-2xl font-semibold">Brand Owner Dashboard</h2>
            <p className="mt-2 text-sm text-[var(--muted)]">
              Manage your distribution network and monitor operations.
            </p>
          </div>

          <div className="mt-6 grid gap-4 md:grid-cols-5">
            {[
              {
                key: "users",
                title: "Manage Users",
                description: "Members, trainers, staff",
                icon: (
                  <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8">
                    <path d="M16 19v-2a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v2" />
                    <circle cx="9" cy="7" r="3" />
                    <path d="M22 19v-2a4 4 0 0 0-3-3.87" />
                    <path d="M16 3.13a4 4 0 0 1 0 7.75" />
                  </svg>
                )
              },
              {
                key: "inventory",
                title: "Inventory",
                description: "Products & imagery",
                icon: (
                  <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8">
                    <path d="m21 16-4 4-4-4" />
                    <path d="M17 20V4" />
                    <path d="m3 8 4-4 4 4" />
                    <path d="M7 4v16" />
                  </svg>
                )
              },
              {
                key: "orders",
                title: "Orders",
                description: "Trainer purchase flow",
                icon: (
                  <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8">
                    <circle cx="9" cy="21" r="1" />
                    <circle cx="20" cy="21" r="1" />
                    <path d="M1 1h4l2.7 13.4a2 2 0 0 0 2 1.6h9.7a2 2 0 0 0 2-1.6l1.6-8.4H6" />
                  </svg>
                )
              },
              {
                key: "analytics",
                title: "Analytics",
                description: "Revenue & cohorts",
                icon: (
                  <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8">
                    <path d="M3 3v18h18" />
                    <path d="m19 9-5 5-4-4-5 5" />
                  </svg>
                )
              },
              {
                key: "hero",
                title: "Trainer Hero",
                description: "Landing page content",
                icon: (
                  <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8">
                    <path d="M3 5h18v14H3z" />
                    <path d="m3 15 5-5 4 4 5-6 4 7" />
                  </svg>
                )
              }
            ].map((card) => (
              <button
                key={card.key}
                type="button"
                onClick={() => setActivePanel(card.key as PanelKey)}
                className="rounded-2xl border border-[var(--stroke)] bg-[var(--card)] p-4 text-left shadow-sm backdrop-blur transition hover:border-[color:var(--accent-primary)]"
              >
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--stroke)] bg-[var(--card-alt)] text-[color:var(--accent-primary)]">
                    {card.icon}
                  </div>
                  <div>
                    <div className="text-sm font-semibold">{card.title}</div>
                    <div className="text-xs text-[var(--muted)]">{card.description}</div>
                  </div>
                </div>
              </button>
            ))}
          </div>

          <div className="mt-6 grid gap-4 md:grid-cols-4">
            {[
              {
                title: "Total Revenue",
                value: formatCurrency(analytics.totals.total),
                note: revenueTrend,
                icon: "$",
                accent: "text-emerald-600"
              },
              {
                title: "Active Partners",
                value: overview.stats.trainers,
                note: overview.stats.suspended ? `${overview.stats.suspended} flagged` : "Active",
                icon: "P",
                accent: "text-blue-600"
              },
              {
                title: "Products In Stock",
                value: inventoryTotal,
                note: lowStockCount ? `${lowStockCount} low stock` : "Stable",
                icon: "I",
                accent: "text-violet-600"
              },
              {
                title: "Pending Orders",
                value: pendingOrders,
                note: pendingOrders ? `${pendingOrders} urgent` : "Clear",
                icon: "O",
                accent: "text-amber-600"
              }
            ].map((metric) => (
              <div key={metric.title} className="rounded-2xl border border-[var(--stroke)] bg-[var(--card)] p-4 shadow-sm backdrop-blur">
                <div className="flex items-center justify-between">
                  <div
                    className={`flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--stroke)] bg-[var(--card-alt)] text-sm font-semibold ${
                      metric.accent
                    }`}
                  >
                    {metric.icon}
                  </div>
                  <span className="rounded-full border border-[var(--stroke)] bg-[var(--card-alt)] px-2 py-1 text-[10px] uppercase tracking-[0.3em] text-[var(--muted)]">
                    {metric.note}
                  </span>
                </div>
                <div className="mt-3 text-xs uppercase tracking-[0.3em] text-[var(--muted)]">{metric.title}</div>
                <div className="mt-2 text-xl font-semibold">{metric.value}</div>
              </div>
            ))}
          </div>

          <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
            <div className="rounded-3xl border border-[var(--stroke)] bg-[var(--card)] p-6 shadow-[var(--shadow)] backdrop-blur">
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-semibold">Recent Orders</h3>
                <span className="text-xs uppercase tracking-[0.3em] text-[var(--muted)]">View all</span>
              </div>
              <div className="mt-4 space-y-3">
                {recentOrders.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-[var(--stroke)] bg-[var(--card-alt)] px-4 py-6 text-sm text-[var(--muted)]">
                    No recent orders yet.
                  </div>
                ) : (
                  recentOrders.map((order) => (
                    <div key={order.id} className="rounded-2xl border border-[var(--stroke)] bg-[var(--card-alt)] p-4 backdrop-blur">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <div className="text-xs uppercase tracking-[0.3em] text-[var(--muted)]">{order.order_code}</div>
                          <div className="mt-1 text-sm font-semibold">{order.trainer_access_id || "Trainer"}</div>
                          <div className="mt-1 text-xs text-[var(--muted)]">
                            {renderItemsPreview(order)} • {formatShortDate(order.created_at)}
                          </div>
                        </div>
                        <div className="text-right">
                          <div className="text-sm font-semibold">{formatCurrency(order.amount)}</div>
                          <span className={statusTone(order.status)}>{order.status}</span>
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="rounded-3xl border border-[var(--stroke)] bg-[var(--card)] p-6 shadow-[var(--shadow)] backdrop-blur">
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-semibold">Pending Approvals</h3>
                <span className="text-xs uppercase tracking-[0.3em] text-[var(--muted)]">View all</span>
              </div>
              <div className="mt-4 space-y-4">
                {attentionList.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-[var(--stroke)] bg-[var(--card-alt)] px-4 py-6 text-sm text-[var(--muted)]">
                    No pending approvals right now.
                  </div>
                ) : (
                  attentionList.map((member) => (
                    <div key={member.id} className="rounded-2xl border border-[var(--stroke)] bg-[var(--card-alt)] p-4 backdrop-blur">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <div className="text-sm font-semibold">{member.name}</div>
                          <div className="mt-1 text-xs text-[var(--muted)]">{member.reason}</div>
                          <div className="mt-1 text-xs text-[var(--muted)]">{member.email}</div>
                        </div>
                        <div className="text-xs uppercase tracking-[0.3em] text-[var(--muted)]">
                          {formatRelative(member.nextReview || member.lastCheckin)}
                        </div>
                      </div>
                      <div className="mt-3 grid gap-2 sm:grid-cols-2">
                        <button
                          type="button"
                          className="rounded-xl border border-[var(--stroke)] bg-[color:var(--accent-primary)] px-3 py-2 text-[11px] font-semibold uppercase tracking-[0.3em] text-white"
                        >
                          Approve
                        </button>
                        <button
                          type="button"
                          className="rounded-xl border border-[var(--stroke)] px-3 py-2 text-[11px] font-semibold uppercase tracking-[0.3em] text-[var(--muted)]"
                        >
                          Review
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div>
          <div className="mt-6">
            <button
              type="button"
              onClick={() => setActivePanel("overview")}
              className="text-xs font-semibold uppercase tracking-[0.3em] text-[color:var(--accent-primary)]"
            >
              ← Back to Dashboard
            </button>
            <div className="mt-3 flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className="text-2xl font-semibold">{activeConfig?.title}</h2>
                <p className="mt-2 text-sm text-[var(--muted)]">{activeConfig?.subtitle}</p>
              </div>
              {activeConfig?.action && (
                <button
                  type="button"
                  onClick={handlePanelAction}
                  className="rounded-xl border border-[var(--stroke)] bg-[color:var(--accent-primary)] px-4 py-2 text-[11px] font-semibold uppercase tracking-[0.3em] text-white"
                >
                  {activeConfig.action}
                </button>
              )}
            </div>
          </div>

          {activePanel === "users" && (
            <div>
              <div className="mt-6 grid gap-4 md:grid-cols-4">
                {[
                  { label: "All", value: userSummary.total, filterValue: "all" },
                  { label: "Active", value: userSummary.active, filterValue: "ACTIVE" },
                  { label: "Pending", value: userSummary.pending, filterValue: null },
                  { label: "Suspended", value: userSummary.suspended, filterValue: "SUSPENDED" }
                ].map((chip) => (
                  <button
                    key={chip.label}
                    type="button"
                    onClick={() => {
                      if (!chip.filterValue) return;
                      setFilters((prev) => ({ ...prev, status: chip.filterValue }));
                    }}
                    className={`rounded-2xl border border-[var(--stroke)] px-4 py-3 text-left shadow-sm backdrop-blur transition hover:border-[color:var(--accent-primary)] ${
                      chip.filterValue && filters.status === chip.filterValue
                        ? "bg-[color:var(--accent-soft)]"
                        : "bg-[var(--card)]"
                    }`}
                  >
                    <div className="text-lg font-semibold">{chip.value}</div>
                    <div className="text-xs uppercase tracking-[0.3em] text-[var(--muted)]">{chip.label}</div>
                  </button>
                ))}
              </div>

              <div className="mt-4 rounded-2xl border border-[var(--stroke)] bg-[var(--card)] p-4 backdrop-blur">
                <div className="grid gap-3 md:grid-cols-3">
                  <input
                    value={filters.query}
                    onChange={(event) => setFilters((prev) => ({ ...prev, query: event.target.value }))}
                    placeholder="Search users..."
                    className="rounded-xl border border-[var(--stroke)] bg-[var(--card-alt)] px-3 py-2 text-sm"
                  />
                  <select
                    value={filters.role}
                    onChange={(event) => setFilters((prev) => ({ ...prev, role: event.target.value }))}
                    className="rounded-xl border border-[var(--stroke)] bg-[var(--card-alt)] px-3 py-2 text-sm"
                  >
                    <option value="all">All Roles</option>
                    <option value="member">Members</option>
                    <option value="trainer">Trainers</option>
                    <option value="staff">Staff</option>
                  </select>
                  <select
                    value={filters.status}
                    onChange={(event) => setFilters((prev) => ({ ...prev, status: event.target.value }))}
                    className="rounded-xl border border-[var(--stroke)] bg-[var(--card-alt)] px-3 py-2 text-sm"
                  >
                    <option value="all">All Status</option>
                    <option value="ACTIVE">Active</option>
                    <option value="SUSPENDED">Suspended</option>
                  </select>
                </div>
              </div>

              <div className="mt-4 space-y-3">
                {filteredUsers.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-[var(--stroke)] bg-[var(--card-alt)] px-4 py-6 text-sm text-[var(--muted)]">
                    No users found.
                  </div>
                ) : (
                  filteredUsers.map((userRow) => {
                    const status = userRow.status || "ACTIVE";
                    const roleLabel =
                      userRow.role === "TRAINER"
                        ? "Certified Trainer"
                        : userRow.role === "MEMBER"
                        ? "Gym Owner"
                        : "Staff";
                    const trainerStats = userRow.role === "TRAINER" ? trainerOrderStats.get(userRow.accessId || "") : null;
                    return (
                      <div key={`${userRow.role}-${userRow.id}`} className="rounded-2xl border border-[var(--stroke)] bg-[var(--card-alt)] p-4 backdrop-blur">
                        <div className="flex flex-wrap items-start justify-between gap-4">
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-sm font-semibold">{userRow.name || userRow.accessId}</span>
                              <span className={statusTone(status)}>{status.toLowerCase()}</span>
                            </div>
                            <div className="mt-1 text-xs text-[var(--muted)]">{userRow.gymName || roleLabel}</div>
                            <div className="mt-3 flex flex-wrap gap-4 text-xs text-[var(--muted)]">
                              <span>{userRow.email || "No email"}</span>
                              <span>{userRow.phone || "No phone"}</span>
                            </div>
                          </div>
                          <div className="text-right">
                            <div className="text-xs text-[var(--muted)]">Orders</div>
                            <div className="text-sm font-semibold">{trainerStats?.orders ?? 0}</div>
                            <div className="mt-2 text-xs text-[var(--muted)]">Total Spent</div>
                            <div className="text-sm font-semibold">{formatCurrency(trainerStats?.total ?? 0)}</div>
                            <div className="mt-3 flex flex-wrap items-center gap-2">
                              <button
                                type="button"
                                onClick={() => updateStatus(userRow, status === "ACTIVE" ? "SUSPENDED" : "ACTIVE")}
                                className="rounded-xl border border-[var(--stroke)] px-3 py-2 text-[10px] uppercase tracking-[0.3em]"
                              >
                                {status === "ACTIVE" ? "Suspend" : "Activate"}
                              </button>
                              <button
                                type="button"
                                className="rounded-xl border border-[var(--stroke)] bg-[var(--card)] px-3 py-2 text-[10px] uppercase tracking-[0.3em] text-[var(--muted)]"
                              >
                                View Details
                              </button>
                            </div>
                          </div>
                        </div>
                        {userRow.role === "MEMBER" && (
                          <div className="mt-3 flex items-center gap-2 text-xs">
                            <span className="text-[var(--muted)]">Assign Trainer</span>
                            <input
                              value={assignments[userRow.id] ?? userRow.trainerAccessId ?? ""}
                              onChange={(event) =>
                                setAssignments((prev) => ({ ...prev, [userRow.id]: event.target.value }))
                              }
                              placeholder="trainer-id"
                              className="rounded-lg border border-[var(--stroke)] bg-[var(--card)] px-2 py-1 text-xs"
                            />
                            <button
                              type="button"
                              onClick={() => assignTrainer(userRow.id)}
                              className="rounded-lg border border-[var(--stroke)] px-2 py-1 text-[10px] uppercase tracking-[0.3em]"
                            >
                              Assign
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>

              <div ref={createUserRef} className="mt-8 rounded-2xl border border-[var(--stroke)] bg-[var(--card)] p-4 backdrop-blur">
                <div className="text-xs font-semibold uppercase tracking-[0.3em] text-[var(--muted)]">Create account</div>
                <div className="mt-3 grid gap-3 md:grid-cols-4">
                  <select
                    value={createForm.role}
                    onChange={(event) => setCreateForm((prev) => ({ ...prev, role: event.target.value }))}
                    className="rounded-xl border border-[var(--stroke)] bg-[var(--card-alt)] px-3 py-2 text-[11px]"
                  >
                    <option value="MEMBER">Member</option>
                    <option value="STAFF">Staff</option>
                  </select>
                  <input
                    value={createForm.name}
                    onChange={(event) => setCreateForm((prev) => ({ ...prev, name: event.target.value }))}
                    placeholder="Name"
                    className="rounded-xl border border-[var(--stroke)] bg-[var(--card-alt)] px-3 py-2 text-[11px]"
                  />
                  <input
                    value={createForm.email}
                    onChange={(event) => setCreateForm((prev) => ({ ...prev, email: event.target.value }))}
                    placeholder="Email"
                    className="rounded-xl border border-[var(--stroke)] bg-[var(--card-alt)] px-3 py-2 text-[11px]"
                  />
                  <input
                    value={createForm.trainerAccessId}
                    onChange={(event) => setCreateForm((prev) => ({ ...prev, trainerAccessId: event.target.value }))}
                    placeholder="Trainer ID (optional)"
                    className="rounded-xl border border-[var(--stroke)] bg-[var(--card-alt)] px-3 py-2 text-[11px]"
                  />
                </div>
                <button
                  type="button"
                  onClick={createUser}
                  className="mt-4 rounded-xl border border-[var(--stroke)] px-4 py-2 text-[11px] font-semibold uppercase tracking-[0.3em] text-[var(--text)] transition hover:border-[color:var(--accent-primary)]"
                >
                  Create user
                </button>
              </div>
            </div>
          )}

          {activePanel === "orders" && (
            <div>
              <div className="mt-6 grid gap-4 md:grid-cols-5">
                {[
                  { label: "Total Orders", value: orderSummary.total },
                  { label: "Pending", value: orderSummary.pending },
                  { label: "Processing", value: orderSummary.processing },
                  { label: "Shipped", value: orderSummary.shipped },
                  { label: "Delivered", value: orderSummary.delivered }
                ].map((metric) => (
                  <div key={metric.label} className="rounded-2xl border border-[var(--stroke)] bg-[var(--card)] p-4 shadow-sm backdrop-blur">
                    <div className="text-lg font-semibold">{metric.value}</div>
                    <div className="text-xs uppercase tracking-[0.3em] text-[var(--muted)]">{metric.label}</div>
                  </div>
                ))}
              </div>

              <div className="mt-4 rounded-2xl border border-[var(--stroke)] bg-[var(--card)] p-4 backdrop-blur">
                <input
                  value={orderQuery}
                  onChange={(event) => setOrderQuery(event.target.value)}
                  placeholder="Search by order ID or trainer name..."
                  className="w-full rounded-xl border border-[var(--stroke)] bg-[var(--card-alt)] px-3 py-2 text-sm"
                />
              </div>

              <div className="mt-4 space-y-3">
                {filteredOrders.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-[var(--stroke)] bg-[var(--card-alt)] px-4 py-6 text-sm text-[var(--muted)]">
                    No orders found.
                  </div>
                ) : (
                  filteredOrders.map((order) => {
                    const items = parseItems(order.items_json);
                    const actionLabel = order.status === "PENDING" ? "Process" : order.status === "SHIPPED" ? "Ship Order" : "Invoice";
                    return (
                    <div key={order.id} className="rounded-2xl border border-[var(--stroke)] bg-[var(--card-alt)] p-4 backdrop-blur">
                      <div className="flex flex-wrap items-start justify-between gap-4">
                        <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-xs font-semibold uppercase tracking-[0.3em]">{order.order_code}</span>
                              <span className={statusTone(order.status)}>{order.status}</span>
                              <span className={statusTone(order.payment_status)}>{order.payment_status}</span>
                            </div>
                            <div className="mt-2 text-sm font-semibold">{order.trainer_access_id || "Trainer"}</div>
                            <div className="mt-1 text-xs text-[var(--muted)]">{formatShortDate(order.created_at)}</div>
                            <div className="mt-3 space-y-1 text-xs text-[var(--muted)]">
                              {items.length ? (
                                items.map((item) => (
                                  <div key={`${order.id}-${item.productId}`}>
                                    {item.title || "Item"} • {item.quantity} × {formatCurrency(item.price)}
                                  </div>
                                ))
                              ) : (
                                <div>No items available</div>
                              )}
                            </div>
                          </div>
                          <div className="text-right">
                            <div className="text-sm font-semibold">{formatCurrency(order.amount)}</div>
                            <div className="mt-3 flex flex-col items-end gap-2">
                              <button
                                type="button"
                                className="rounded-xl border border-[var(--stroke)] bg-[color:var(--accent-primary)] px-3 py-2 text-[10px] uppercase tracking-[0.3em] text-white"
                              >
                                View Details
                              </button>
                              <button
                                type="button"
                                className="rounded-xl border border-[var(--stroke)] px-3 py-2 text-[10px] uppercase tracking-[0.3em]"
                              >
                                {actionLabel}
                              </button>
                              <button
                                type="button"
                                className="rounded-xl border border-[var(--stroke)] bg-[var(--card)] px-3 py-2 text-[10px] uppercase tracking-[0.3em] text-[var(--muted)]"
                              >
                                Invoice
                              </button>
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          )}

          {activePanel === "analytics" && (
            <div>
              <div className="mt-6 grid gap-4 md:grid-cols-4">
                {[
                  { label: "Total Revenue", value: formatCurrency(analytics.totals.total), note: revenueTrend },
                  { label: "Total Orders", value: orders.length, note: `${pendingOrders} pending` },
                  { label: "Active Partners", value: overview.stats.trainers, note: `${overview.stats.trainers} total` },
                  { label: "Avg Order Value", value: formatCurrency(avgOrderValue), note: "Monthly" }
                ].map((metric) => (
                  <div key={metric.label} className="rounded-2xl border border-[var(--stroke)] bg-[var(--card)] p-4 shadow-sm backdrop-blur">
                    <div className="text-xs uppercase tracking-[0.3em] text-[var(--muted)]">{metric.label}</div>
                    <div className="mt-2 text-xl font-semibold">{metric.value}</div>
                    <div className="mt-2 text-xs text-emerald-600">{metric.note}</div>
                  </div>
                ))}
              </div>

              <div className="mt-6 rounded-3xl border border-[var(--stroke)] bg-[var(--card)] p-6 shadow-[var(--shadow)] backdrop-blur">
                <div className="text-sm font-semibold">Revenue & Orders Trend</div>
                <div className="mt-1 text-xs text-[var(--muted)]">Monthly performance overview</div>
                <div className="mt-4 h-28">
                  {analytics.series.length === 0 ? (
                    <div className="flex h-full items-center justify-center rounded-2xl border border-dashed border-[var(--stroke)] bg-[var(--card-alt)] text-xs text-[var(--muted)]">
                      No revenue data yet.
                    </div>
                  ) : (
                    <svg viewBox="0 0 100 100" className="h-full w-full">
                      <polyline
                        fill="none"
                        stroke="var(--accent-primary)"
                        strokeWidth="2"
                        points={revenueLine}
                      />
                    </svg>
                  )}
                </div>
                <div className="mt-2 flex items-center justify-between text-[10px] uppercase tracking-[0.3em] text-[var(--muted)]">
                  {analytics.series.map((point) => (
                    <span key={point.label}>{point.label}</span>
                  ))}
                </div>
              </div>

              <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
                <div className="rounded-3xl border border-[var(--stroke)] bg-[var(--card)] p-6 shadow-sm backdrop-blur">
                  <div className="text-sm font-semibold">Sales by Category</div>
                  <div className="mt-1 text-xs text-[var(--muted)]">Product category distribution</div>
                  <div className="mt-4 space-y-3">
                    {categoryStats.length === 0 ? (
                      <div className="rounded-2xl border border-dashed border-[var(--stroke)] bg-[var(--card-alt)] px-4 py-6 text-xs text-[var(--muted)]">
                        No category data yet.
                      </div>
                    ) : (
                      categoryStats.map((category) => (
                        <div key={category.name}>
                          <div className="flex items-center justify-between text-xs text-[var(--muted)]">
                            <span>{category.name}</span>
                            <span>{category.percent}%</span>
                          </div>
                          <div className="mt-2 h-1 w-full bg-[color:var(--stroke)]">
                            <div
                              className="h-full bg-[color:var(--accent-primary)]"
                              style={{ width: `${category.percent}%` }}
                            />
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>

                <div className="rounded-3xl border border-[var(--stroke)] bg-[var(--card)] p-6 shadow-sm backdrop-blur">
                  <div className="text-sm font-semibold">Top Partners</div>
                  <div className="mt-1 text-xs text-[var(--muted)]">Highest performing partners this year</div>
                  <div className="mt-4 space-y-3">
                    {topPartners.length === 0 ? (
                      <div className="rounded-2xl border border-dashed border-[var(--stroke)] bg-[var(--card-alt)] px-4 py-6 text-xs text-[var(--muted)]">
                        No partner data yet.
                      </div>
                    ) : (
                      topPartners.map((partner, index) => (
                        <div key={partner.name} className="flex items-center justify-between rounded-2xl border border-[var(--stroke)] bg-[var(--card-alt)] px-3 py-3 text-sm backdrop-blur">
                          <div className="flex items-center gap-3">
                            <div className="flex h-8 w-8 items-center justify-center rounded-xl border border-[var(--stroke)] bg-[var(--card)] text-xs font-semibold">
                              #{index + 1}
                            </div>
                            <div>
                              <div className="text-sm font-semibold">{partner.name}</div>
                              <div className="text-xs text-[var(--muted)]">{partner.orders} orders</div>
                            </div>
                          </div>
                          <div className="text-right">
                            <div className="text-sm font-semibold">{formatCurrency(partner.total)}</div>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {activePanel === "hero" && (
            <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,0.8fr)]">
              <div
                ref={heroFormRef}
                className="rounded-3xl border border-[var(--stroke)] bg-[var(--card)] p-6 shadow-[var(--shadow)] backdrop-blur"
              >
                <div className="flex items-center justify-between">
                  <h3 className="text-lg font-semibold">Hero Content</h3>
                  <span className="text-xs uppercase tracking-[0.3em] text-[var(--muted)]">Trainer landing</span>
                </div>
                <p className="mt-2 text-sm text-[var(--muted)]">
                  Update the hero headline, call-to-actions, and carousel images shown to trainers.
                </p>

                <div className="mt-4 grid gap-3">
                  <input
                    value={heroSettings.badge || ""}
                    onChange={(event) => setHeroSettings((prev) => ({ ...prev, badge: event.target.value }))}
                    placeholder="Badge text (e.g. Partner Network)"
                    className="rounded-xl border border-[var(--stroke)] bg-[var(--card-alt)] px-3 py-2 text-sm"
                  />
                  <input
                    value={heroSettings.title}
                    onChange={(event) => setHeroSettings((prev) => ({ ...prev, title: event.target.value }))}
                    placeholder="Hero title"
                    className="rounded-xl border border-[var(--stroke)] bg-[var(--card-alt)] px-3 py-2 text-sm"
                  />
                  <textarea
                    value={heroSettings.subtitle || ""}
                    onChange={(event) => setHeroSettings((prev) => ({ ...prev, subtitle: event.target.value }))}
                    placeholder="Hero subtitle"
                    className="min-h-[110px] rounded-xl border border-[var(--stroke)] bg-[var(--card-alt)] px-3 py-2 text-sm"
                  />
                  <div className="grid gap-3 md:grid-cols-2">
                    <input
                      value={heroSettings.primaryLabel || ""}
                      onChange={(event) => setHeroSettings((prev) => ({ ...prev, primaryLabel: event.target.value }))}
                      placeholder="Primary button label"
                      className="rounded-xl border border-[var(--stroke)] bg-[var(--card-alt)] px-3 py-2 text-sm"
                    />
                    <select
                      value={heroSettings.primaryAction || ""}
                      onChange={(event) => setHeroSettings((prev) => ({ ...prev, primaryAction: event.target.value }))}
                      className="rounded-xl border border-[var(--stroke)] bg-[var(--card-alt)] px-3 py-2 text-sm"
                    >
                      <option value="">Primary action</option>
                      {heroActionOptions.map((option) => (
                        <option key={option.value} value={option.value}>
                          {option.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="grid gap-3 md:grid-cols-2">
                    <input
                      value={heroSettings.secondaryLabel || ""}
                      onChange={(event) => setHeroSettings((prev) => ({ ...prev, secondaryLabel: event.target.value }))}
                      placeholder="Secondary button label"
                      className="rounded-xl border border-[var(--stroke)] bg-[var(--card-alt)] px-3 py-2 text-sm"
                    />
                    <select
                      value={heroSettings.secondaryAction || ""}
                      onChange={(event) => setHeroSettings((prev) => ({ ...prev, secondaryAction: event.target.value }))}
                      className="rounded-xl border border-[var(--stroke)] bg-[var(--card-alt)] px-3 py-2 text-sm"
                    >
                      <option value="">Secondary action</option>
                      {heroActionOptions.map((option) => (
                        <option key={option.value} value={option.value}>
                          {option.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <input
                    value={heroSettings.imageUrl || ""}
                    onChange={(event) => setHeroSettings((prev) => ({ ...prev, imageUrl: event.target.value }))}
                    placeholder="Hero image URL (optional)"
                    className="rounded-xl border border-[var(--stroke)] bg-[var(--card-alt)] px-3 py-2 text-sm"
                  />
                  <input
                    value={heroSettings.imageAlt || ""}
                    onChange={(event) => setHeroSettings((prev) => ({ ...prev, imageAlt: event.target.value }))}
                    placeholder="Image alt text"
                    className="rounded-xl border border-[var(--stroke)] bg-[var(--card-alt)] px-3 py-2 text-sm"
                  />
                  <div className="rounded-2xl border border-[var(--stroke)] bg-[var(--card-alt)] p-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <div className="text-xs font-semibold uppercase tracking-[0.3em] text-[var(--muted)]">
                          Carousel images
                        </div>
                        <div className="mt-1 text-[11px] text-[var(--muted)]">
                          Optional. If set, the trainer hero rotates through these images.
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={addHeroSlide}
                        className="rounded-full border border-[var(--stroke)] bg-[var(--card)] px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.3em] text-[var(--muted)]"
                      >
                        Add Slide
                      </button>
                    </div>
                    <div className="mt-3 space-y-3">
                      {heroSlides.length ? (
                        heroSlides.map((slide, index) => (
                          <div key={`hero-slide-${index}`} className="grid gap-2 md:grid-cols-[1.4fr_1fr_auto]">
                            <input
                              value={slide.url || ""}
                              onChange={(event) => updateHeroSlide(index, "url", event.target.value)}
                              placeholder="Image URL"
                              className="rounded-xl border border-[var(--stroke)] bg-[var(--card)] px-3 py-2 text-sm"
                            />
                            <input
                              value={slide.alt || ""}
                              onChange={(event) => updateHeroSlide(index, "alt", event.target.value)}
                              placeholder="Alt text"
                              className="rounded-xl border border-[var(--stroke)] bg-[var(--card)] px-3 py-2 text-sm"
                            />
                            <button
                              type="button"
                              onClick={() => removeHeroSlide(index)}
                              className="rounded-xl border border-[var(--stroke)] px-3 py-2 text-[10px] font-semibold uppercase tracking-[0.3em] text-[var(--muted)]"
                            >
                              Remove
                            </button>
                          </div>
                        ))
                      ) : (
                        <div className="rounded-xl border border-dashed border-[var(--stroke)] bg-[var(--card)] px-3 py-2 text-xs text-[var(--muted)]">
                          No carousel images yet.
                        </div>
                      )}
                    </div>
                  </div>
                  {heroError && <div className="text-xs text-red-400">{heroError}</div>}
                  {heroNotice && <div className="text-xs text-emerald-400">{heroNotice}</div>}
                  <div className="flex flex-wrap gap-3">
                    <button
                      type="button"
                      onClick={saveHero}
                      className="rounded-xl border border-[var(--stroke)] bg-[color:var(--accent-primary)] px-4 py-2 text-[11px] font-semibold uppercase tracking-[0.3em] text-white"
                    >
                      Save Hero
                    </button>
                    <button
                      type="button"
                      onClick={() => loadHero()}
                      className="rounded-xl border border-[var(--stroke)] px-4 py-2 text-[11px] font-semibold uppercase tracking-[0.3em] text-[var(--muted)]"
                    >
                      Reset
                    </button>
                  </div>
                </div>
              </div>

              <div className="rounded-3xl border border-[var(--stroke)] bg-[var(--card)] p-6 shadow-[var(--shadow)] backdrop-blur">
                <div className="text-xs uppercase tracking-[0.3em] text-[var(--muted)]">Live preview</div>
                <div className="mt-4 rounded-2xl border border-[var(--stroke)] bg-[var(--card-alt)] p-5">
                  {heroSettings.badge && (
                    <div className="inline-flex items-center gap-2 rounded-full border border-[var(--stroke)] bg-[var(--card)] px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.3em] text-[var(--muted)]">
                      <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                      {heroSettings.badge}
                    </div>
                  )}
                  <div className="mt-4 text-2xl font-semibold">{heroSettings.title}</div>
                  {heroSettings.subtitle && (
                    <div className="mt-2 text-sm text-[var(--muted)]">{heroSettings.subtitle}</div>
                  )}
                  <div className="mt-4 flex flex-wrap gap-2">
                    {heroSettings.primaryLabel && (
                      <span className="rounded-xl border border-[var(--stroke)] bg-[color:var(--accent-primary)] px-3 py-2 text-[10px] font-semibold uppercase tracking-[0.3em] text-white">
                        {heroSettings.primaryLabel}
                      </span>
                    )}
                    {heroSettings.secondaryLabel && (
                      <span className="rounded-xl border border-[var(--stroke)] px-3 py-2 text-[10px] font-semibold uppercase tracking-[0.3em] text-[var(--muted)]">
                        {heroSettings.secondaryLabel}
                      </span>
                    )}
                  </div>
                  {heroPreviewSlide && (
                    <div className="mt-4 overflow-hidden rounded-2xl border border-[var(--stroke)]">
                      <img
                        src={heroPreviewSlide.url}
                        alt={heroPreviewSlide.alt || "Hero preview"}
                        className="h-40 w-full object-cover"
                      />
                    </div>
                  )}
                  {heroSlides.length > 1 && (
                    <div className="mt-2 text-xs text-[var(--muted)]">{heroSlides.length} slides configured.</div>
                  )}
                </div>
              </div>
            </div>
          )}

          {activePanel === "inventory" && (
            <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
              <div
                ref={productFormRef}
                className="rounded-3xl border border-[var(--stroke)] bg-[var(--card)] p-6 shadow-[var(--shadow)] backdrop-blur"
              >
                <div className="flex items-center justify-between">
                  <h3 className="text-lg font-semibold">Product Studio</h3>
                  <span className="text-xs uppercase tracking-[0.3em] text-[var(--muted)]">R2 enabled</span>
                </div>
                <p className="mt-2 text-sm text-[var(--muted)]">
                  Upload product visuals to Cloudflare R2 and publish updates to the catalog.
                </p>

                <div className="mt-4 flex flex-wrap items-center gap-2">
                  {[
                    { key: "standard", label: "Standard", targetId: "" },
                    { key: "combo", label: "Combo Offer", targetId: comboCategoryId },
                    { key: "deal", label: "Best Deal", targetId: dealCategoryId }
                  ].map((option) => (
                    <button
                      key={option.key}
                      type="button"
                      onClick={() =>
                        setProductForm((prev) => ({
                          ...prev,
                          categoryId: option.targetId || ""
                        }))
                      }
                      className={`rounded-full border border-[var(--stroke)] px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.3em] transition ${
                        productType === option.key
                          ? "bg-[color:var(--accent-primary)] text-white"
                          : "bg-[var(--card-alt)] text-[var(--muted)] hover:text-[var(--text)]"
                      }`}
                    >
                      {option.label}
                    </button>
                  ))}
                  {(!comboCategoryId || !dealCategoryId) && (
                    <button
                      type="button"
                      onClick={loadCategories}
                      className="rounded-full border border-[var(--stroke)] px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.3em] text-[var(--muted)]"
                    >
                      Refresh Categories
                    </button>
                  )}
                </div>

                <div className="mt-4 grid gap-3">
                  <input
                    value={productForm.title}
                    onChange={(event) => setProductForm((prev) => ({ ...prev, title: event.target.value }))}
                    placeholder="Product title"
                    className="rounded-xl border border-[var(--stroke)] bg-[var(--card-alt)] px-3 py-2 text-sm"
                  />
                  <textarea
                    value={productForm.description}
                    onChange={(event) => setProductForm((prev) => ({ ...prev, description: event.target.value }))}
                    placeholder="Short description"
                    className="min-h-[90px] rounded-xl border border-[var(--stroke)] bg-[var(--card-alt)] px-3 py-2 text-sm"
                  />
                  <div className="grid gap-3 md:grid-cols-2">
                    <input
                      value={productForm.price}
                      onChange={(event) => setProductForm((prev) => ({ ...prev, price: event.target.value }))}
                      placeholder="Price"
                      type="number"
                      min="0"
                      className="rounded-xl border border-[var(--stroke)] bg-[var(--card-alt)] px-3 py-2 text-sm"
                    />
                    <input
                      value={productForm.stock}
                      onChange={(event) => setProductForm((prev) => ({ ...prev, stock: event.target.value }))}
                      placeholder="Stock"
                      type="number"
                      min="0"
                      className="rounded-xl border border-[var(--stroke)] bg-[var(--card-alt)] px-3 py-2 text-sm"
                    />
                  </div>
                  <div className="grid gap-3 md:grid-cols-2">
                    <select
                      value={productForm.categoryId}
                      onChange={(event) => setProductForm((prev) => ({ ...prev, categoryId: event.target.value }))}
                      className="rounded-xl border border-[var(--stroke)] bg-[var(--card-alt)] px-3 py-2 text-sm"
                    >
                      <option value="">No category</option>
                      {categories.map((category) => (
                        <option key={category.id} value={category.id}>
                          {category.name}
                        </option>
                      ))}
                    </select>
                    <select
                      value={productForm.active ? "active" : "inactive"}
                      onChange={(event) => setProductForm((prev) => ({ ...prev, active: event.target.value === "active" }))}
                      className="rounded-xl border border-[var(--stroke)] bg-[var(--card-alt)] px-3 py-2 text-sm"
                    >
                      <option value="active">Active</option>
                      <option value="inactive">Inactive</option>
                    </select>
                  </div>
                  <div className="rounded-2xl border border-dashed border-[var(--stroke)] bg-[var(--card-alt)] px-4 py-4">
                    <div className="text-xs uppercase tracking-[0.3em] text-[var(--muted)]">Upload images</div>
                    <div className="mt-2 text-sm text-[var(--muted)]">Drag files or choose to upload into R2.</div>
                    <input
                      type="file"
                      accept="image/*"
                      multiple
                      onChange={(event) => {
                        handleUpload(event.target.files);
                        event.currentTarget.value = "";
                      }}
                      className="mt-3 text-sm"
                    />
                    {uploading && <div className="mt-2 text-xs text-[var(--muted)]">Uploading images...</div>}
                    {productError && <div className="mt-2 text-xs text-red-400">{productError}</div>}
                    {productNotice && <div className="mt-2 text-xs text-emerald-500">{productNotice}</div>}
                  </div>
                  {productImages.length > 0 && (
                    <div className="grid gap-3 md:grid-cols-3">
                      {productImages.map((url) => (
                        <div key={url} className="rounded-xl border border-[var(--stroke)] bg-[var(--card-alt)] p-2 backdrop-blur">
                          <img src={url} alt="Product" className="h-24 w-full rounded-lg object-cover" />
                          <button
                            type="button"
                            onClick={() => setProductImages((prev) => prev.filter((img) => img !== url))}
                            className="mt-2 w-full rounded-lg border border-[var(--stroke)] px-2 py-1 text-[10px] uppercase tracking-[0.3em] text-[var(--muted)]"
                          >
                            Remove
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                  <div className="flex flex-wrap gap-3">
                    <button
                      type="button"
                      onClick={saveProduct}
                      disabled={uploading}
                      className="rounded-xl border border-[var(--stroke)] bg-[color:var(--accent-primary)] px-4 py-2 text-[11px] font-semibold uppercase tracking-[0.3em] text-white disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      {productForm.id ? "Update product" : "Create product"}
                    </button>
                    <button
                      type="button"
                      onClick={() => resetProductForm(true)}
                      className="rounded-xl border border-[var(--stroke)] px-4 py-2 text-[11px] font-semibold uppercase tracking-[0.3em] text-[var(--muted)]"
                    >
                      Clear form
                    </button>
                  </div>
                </div>
              </div>

              <div className="rounded-3xl border border-[var(--stroke)] bg-[var(--card)] p-6 shadow-[var(--shadow)] backdrop-blur">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-lg font-semibold">Product Library</h3>
                    <p className="text-sm text-[var(--muted)]">Search, edit, and control catalog visibility.</p>
                  </div>
                  <input
                    value={productQuery}
                    onChange={(event) => setProductQuery(event.target.value)}
                    placeholder="Search products"
                    className="rounded-xl border border-[var(--stroke)] bg-[var(--card-alt)] px-3 py-2 text-sm"
                  />
                </div>

                <div className="mt-4 space-y-3">
                  {filteredProducts.length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-[var(--stroke)] bg-[var(--card-alt)] px-4 py-6 text-sm text-[var(--muted)]">
                      No products found.
                    </div>
                  ) : (
                    filteredProducts.map((product) => (
                      <div key={product.id} className="rounded-2xl border border-[var(--stroke)] bg-[var(--card-alt)] p-4 backdrop-blur">
                        <div className="flex flex-wrap items-center justify-between gap-4">
                          <div className="flex items-center gap-3">
                            <div className="h-14 w-14 overflow-hidden rounded-xl border border-[var(--stroke)] bg-[var(--card)]">
                              {product.productImages?.[0]?.url ? (
                                <img
                                  src={product.productImages[0].url}
                                  alt={product.title}
                                  className="h-full w-full object-cover"
                                />
                              ) : (
                                <div className="flex h-full items-center justify-center text-[10px] uppercase tracking-[0.3em] text-[var(--muted)]">
                                  No image
                                </div>
                              )}
                            </div>
                            <div>
                              <div className="text-sm font-semibold">{product.title}</div>
                              <div className="mt-1 text-xs text-[var(--muted)]">
                                {product.category?.name || "Uncategorized"} • Stock {product.stock}
                              </div>
                              <div className="mt-1 text-xs uppercase tracking-[0.3em] text-[var(--muted)]">
                                {formatCurrency(product.price)}
                              </div>
                            </div>
                          </div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className={statusTone(product.active ? "ACTIVE" : "SUSPENDED")}>
                              {product.active ? "Active" : "Inactive"}
                            </span>
                            <button
                              type="button"
                              onClick={() => startEdit(product)}
                              className="rounded-xl border border-[var(--stroke)] px-3 py-2 text-[10px] uppercase tracking-[0.3em]"
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => deleteProduct(product)}
                              className="rounded-xl border border-[var(--stroke)] px-3 py-2 text-[10px] uppercase tracking-[0.3em] text-red-500"
                            >
                              Delete
                            </button>
                          </div>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
};
