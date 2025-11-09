"use client";

import { useEffect, useMemo, useState } from "react";
import { signOut } from "next-auth/react";
import {
  BarChart3,
  CalendarClock,
  Layers3,
  LogOut,
  PieChart as PieChartIcon,
  PlusCircle,
} from "lucide-react";
import { Cell, Legend, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";

type BudgetStatus = "OPEN" | "CLOSED";

type BudgetSummary = {
  id: string;
  name: string | null;
  status: BudgetStatus;
  startDate: string;
  endDate: string | null;
  openingBalance: number;
  closingBalance: number | null;
  totalSpent: number;
  remaining: number;
  durationDays: number;
};

type CategorySummary = {
  id: string;
  name: string;
  description: string | null;
};

type ExpenseItem = {
  id: string;
  amount: number;
  occurredAt: string;
  note: string | null;
  categoryId: string;
  categoryName: string;
  budgetId: string;
};

type ReportEntry = {
  categoryId: string;
  categoryName: string;
  amount: number;
};

type ReportsByBudget = Record<string, ReportEntry[]>;

type DashboardClientProps = {
  budgets: BudgetSummary[];
  categories: CategorySummary[];
  initialExpenses: ExpenseItem[];
  reports: ReportsByBudget;
};

type FormState = {
  isSubmitting: boolean;
  error: string | null;
  success: string | null;
};

type DashboardView = "overview" | "categories" | "expenses" | "reports" | "history";

const NAV_ITEMS: Array<{ id: DashboardView; label: string; description: string; icon: React.ComponentType<{ size?: number }> }> = [
  {
    id: "overview",
    label: "Przeglad",
    description: "Podsumowanie okresu, szybkie akcje",
    icon: BarChart3,
  },
  {
    id: "categories",
    label: "Kategorie",
    description: "Zarządzaj kategoriami wydatków",
    icon: Layers3,
  },
  {
    id: "expenses",
    label: "Wydatki",
    description: "Dodawaj i analizuj wydatki",
    icon: PlusCircle,
  },
  {
    id: "reports",
    label: "Raporty",
    description: "Analiza kategorii i wykresy",
    icon: PieChartIcon,
  },
  {
    id: "history",
    label: "Historia",
    description: "Archiwum okresów i raporty",
    icon: CalendarClock,
  },
];

const REPORT_COLORS = [
  "#5B8DEF",
  "#64C2A6",
  "#F6BD60",
  "#EF6F6C",
  "#9B5DE5",
  "#00BBF9",
  "#F15BB5",
  "#FF922B",
  "#51CF66",
  "#C77DFF",
];

type EditableReportEntry = ReportEntry & {
  value: number;
};

function formatCurrency(value: number) {
  return `${value.toFixed(2)} PLN`;
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat("pl-PL").format(new Date(value));
}

export function DashboardClient({
  budgets: initialBudgets,
  categories: initialCategories,
  initialExpenses,
  reports: initialReports,
}: DashboardClientProps) {
  const [budgets, setBudgets] = useState(initialBudgets);
  const [categories, setCategories] = useState(initialCategories);
  const [expenses, setExpenses] = useState(initialExpenses);
  const [reports, setReports] = useState(initialReports);

  const initialReportBudgetId = useMemo(() => {
    if (initialBudgets.length > 0) {
      return initialBudgets[0].id;
    }
    const reportKeys = Object.keys(initialReports);
    return reportKeys.length > 0 ? reportKeys[0] : "";
  }, [initialBudgets, initialReports]);

  const normalizeReportEntries = (entries: ReportEntry[] = []): EditableReportEntry[] =>
    entries.map((entry) => ({ ...entry, value: entry.amount }));

  const [selectedReportBudgetId, setSelectedReportBudgetId] = useState(initialReportBudgetId);
  const [editableReportData, setEditableReportData] = useState<EditableReportEntry[]>(
    normalizeReportEntries(initialReportBudgetId ? initialReports[initialReportBudgetId] : []),
  );

  const [budgetForm, setBudgetForm] = useState<FormState>({ isSubmitting: false, error: null, success: null });
  const [categoryForm, setCategoryForm] = useState<FormState>({ isSubmitting: false, error: null, success: null });
  const [expenseForm, setExpenseForm] = useState<FormState>({ isSubmitting: false, error: null, success: null });

  const [activeView, setActiveView] = useState<DashboardView>("overview");

  const [newBudgetName, setNewBudgetName] = useState("");
  const [newBudgetOpening, setNewBudgetOpening] = useState("");
  const [newBudgetDurationDays, setNewBudgetDurationDays] = useState("30");

  const [newCategoryName, setNewCategoryName] = useState("");
  const [newCategoryDescription, setNewCategoryDescription] = useState("");

  const [expenseAmount, setExpenseAmount] = useState("");
  const [expenseCategoryId, setExpenseCategoryId] = useState("");
  const [expenseNote, setExpenseNote] = useState("");
  const [expenseDate, setExpenseDate] = useState(() => new Date().toISOString().slice(0, 10));

  const currentBudget = useMemo(() => budgets.find((budget) => budget.status === "OPEN") ?? null, [budgets]);

  useEffect(() => {
    setEditableReportData(normalizeReportEntries(reports[selectedReportBudgetId] ?? []));
  }, [reports, selectedReportBudgetId]);

  const activeReportActual = useMemo(() => reports[selectedReportBudgetId] ?? [], [reports, selectedReportBudgetId]);
  const totalReportActual = useMemo(
    () => activeReportActual.reduce((acc, entry) => acc + entry.amount, 0),
    [activeReportActual],
  );
  const totalReportEditable = useMemo(
    () => editableReportData.reduce((acc, entry) => acc + entry.value, 0),
    [editableReportData],
  );

  const handleReportValueChange = (categoryId: string, nextValue: number) => {
    setEditableReportData((prev) =>
      prev.map((entry) => (entry.categoryId === categoryId ? { ...entry, value: Math.max(0, Number.isFinite(nextValue) ? nextValue : 0) } : entry)),
    );
  };

  const handleReportReset = () => {
    setEditableReportData(normalizeReportEntries(activeReportActual));
  };

  const handleCreateBudget: React.FormEventHandler<HTMLFormElement> = async (event) => {
    event.preventDefault();
    if (budgetForm.isSubmitting) return;

    setBudgetForm({ isSubmitting: true, error: null, success: null });

    const parsedOpening = parseFloat(newBudgetOpening.replace(",", "."));
    const parsedDurationDays = parseInt(newBudgetDurationDays, 10);

    if (!Number.isFinite(parsedOpening) || parsedOpening <= 0) {
      setBudgetForm({ isSubmitting: false, error: "Podaj dodatnia kwote poczatkowa", success: null });
      return;
    }

    if (!Number.isFinite(parsedDurationDays) || parsedDurationDays <= 0) {
      setBudgetForm({ isSubmitting: false, error: "Podaj dodatnia liczbe dni", success: null });
      return;
    }

    try {
      const response = await fetch("/api/budget-periods", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: newBudgetName || undefined,
          openingBalance: parsedOpening,
          durationDays: parsedDurationDays,
        }),
      });

      if (!response.ok) {
        const errorText = await response.text();
        let errorMessage = "Nie udalo sie utworzyc okresu";
        try {
          const errorData = JSON.parse(errorText);
          errorMessage = typeof errorData.error === "string" ? errorData.error : errorMessage;
        } catch {
          errorMessage = errorText || errorMessage;
        }
        throw new Error(errorMessage);
      }

      const data = await response.json();

      const period: BudgetSummary = {
        ...data.period,
        totalSpent: 0,
        remaining: data.period.openingBalance,
        durationDays: data.period.durationDays ?? 30,
      };

      setBudgets((prev) => [period, ...prev]);
      setExpenses([]);
      setNewBudgetName("");
      setNewBudgetOpening("");
      setNewBudgetDurationDays("30");
      setActiveView("overview");
      setBudgetForm({ isSubmitting: false, error: null, success: "Nowy okres budzetowy zostal otwarty" });
      window.location.reload();
    } catch (error) {
      setBudgetForm({ isSubmitting: false, error: (error as Error).message, success: null });
    }
  };

  const handleCloseBudget = async (budgetId: string) => {
    if (!window.confirm("Czy na pewno chcesz zamknac aktualny okres?")) {
      return;
    }

    setBudgetForm({ isSubmitting: true, error: null, success: null });

    try {
      const response = await fetch(`/api/budget-periods/${budgetId}/close`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({ error: "Nie udalo sie zamknac okresu" }));
        throw new Error(typeof errorData.error === "string" ? errorData.error : "Nie udalo sie zamknac okresu");
      }

      const data = await response.json();

      const totalSpent: number = data.totalSpent ?? 0;

      setBudgets((prev) =>
        prev.map((budget) =>
          budget.id === budgetId
            ? {
                ...budget,
                status: "CLOSED",
                endDate: data.period.endDate,
                closingBalance: data.period.closingBalance,
                totalSpent,
                remaining: Number((budget.openingBalance - totalSpent).toFixed(2)),
              }
            : budget,
        ),
      );

      setExpenses([]);
      setBudgetForm({ isSubmitting: false, error: null, success: "Okres zostal zamkniety. Mozesz teraz utworzyc nowy." });
      window.location.reload();
    } catch (error) {
      setBudgetForm({ isSubmitting: false, error: (error as Error).message, success: null });
    }
  };

  const handleCreateCategory: React.FormEventHandler<HTMLFormElement> = async (event) => {
    event.preventDefault();
    if (categoryForm.isSubmitting) return;

    setCategoryForm({ isSubmitting: true, error: null, success: null });

    try {
      const response = await fetch("/api/categories", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: newCategoryName,
          description: newCategoryDescription || undefined,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(typeof data.error === "string" ? data.error : "Nie udalo sie dodac kategorii");
      }

      const category: CategorySummary = data.category;
      setCategories((prev) => [...prev, category].sort((a, b) => a.name.localeCompare(b.name, "pl")));
      setNewCategoryName("");
      setNewCategoryDescription("");
      setCategoryForm({ isSubmitting: false, error: null, success: "Dodano nowa kategorie" });
    } catch (error) {
      setCategoryForm({ isSubmitting: false, error: (error as Error).message, success: null });
    }
  };

  const handleDeleteCategory = async (categoryId: string) => {
    if (!window.confirm("Usunac kategorie? Wszystkie wydatki musza byc najpierw usuniete.")) {
      return;
    }

    const response = await fetch(`/api/categories/${categoryId}`, { method: "DELETE" });
    const data = await response.json();

    if (!response.ok) {
      alert(typeof data.error === "string" ? data.error : "Nie udalo sie usunac kategorii");
      return;
    }

    setCategories((prev) => prev.filter((category) => category.id !== categoryId));
  };

  const handleCreateExpense: React.FormEventHandler<HTMLFormElement> = async (event) => {
    event.preventDefault();
    if (expenseForm.isSubmitting || !currentBudget) return;

    if (!expenseCategoryId) {
      setExpenseForm({ isSubmitting: false, error: "Wybierz kategorie", success: null });
      return;
    }

    if (!expenseDate) {
      setExpenseForm({ isSubmitting: false, error: "Podaj date", success: null });
      return;
    }

    setExpenseForm({ isSubmitting: true, error: null, success: null });

    const parsedAmount = parseFloat(expenseAmount.replace(",", "."));

    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setExpenseForm({ isSubmitting: false, error: "Kwota musi byc dodatnia", success: null });
      return;
    }

    try {
      const response = await fetch("/api/expenses", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          budgetId: currentBudget.id,
          categoryId: expenseCategoryId,
          amount: parsedAmount,
          note: expenseNote || undefined,
          occurredAt: expenseDate,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(typeof data.error === "string" ? data.error : "Nie udalo sie dodac wydatku");
      }

      const expense: ExpenseItem = {
        id: data.expense.id,
        amount: data.expense.amount,
        occurredAt: data.expense.occurredAt,
        note: data.expense.note ?? null,
        categoryId: data.expense.categoryId,
        categoryName: data.expense.category.name,
        budgetId: data.expense.budgetId,
      };

      setExpenses((prev) => [expense, ...prev]);
      setBudgets((prev) =>
        prev.map((budget) =>
          budget.id === currentBudget.id
            ? {
                ...budget,
                totalSpent: Number((budget.totalSpent + expense.amount).toFixed(2)),
                remaining: Number((budget.remaining - expense.amount).toFixed(2)),
              }
            : budget,
        ),
      );

      // Aktualizuj raporty po dodaniu wydatku
      setReports((prev) => {
        const budgetReports = prev[currentBudget.id] || [];
        const existingCategoryIndex = budgetReports.findIndex((r) => r.categoryId === expense.categoryId);
        
        if (existingCategoryIndex >= 0) {
          // Aktualizuj istniejącą kategorię
          const updated = [...budgetReports];
          updated[existingCategoryIndex] = {
            ...updated[existingCategoryIndex],
            amount: Number((updated[existingCategoryIndex].amount + expense.amount).toFixed(2)),
          };
          return {
            ...prev,
            [currentBudget.id]: updated.sort((a, b) => b.amount - a.amount),
          };
        } else {
          // Dodaj nową kategorię
          return {
            ...prev,
            [currentBudget.id]: [
              ...budgetReports,
              {
                categoryId: expense.categoryId,
                categoryName: expense.categoryName,
                amount: expense.amount,
              },
            ].sort((a, b) => b.amount - a.amount),
          };
        }
      });

      setExpenseAmount("");
      setExpenseCategoryId("");
      setExpenseNote("");
      setExpenseForm({ isSubmitting: false, error: null, success: "Dodano wydatek" });
    } catch (error) {
      setExpenseForm({ isSubmitting: false, error: (error as Error).message, success: null });
    }
  };

  const handleDeleteExpense = async (expenseId: string, amount: number) => {
    if (!currentBudget) return;
    if (!window.confirm("Usunac wydatek?")) return;

    try {
      const response = await fetch(`/api/expenses/${expenseId}`, { method: "DELETE" });
      const data = await response.json();

      if (!response.ok) {
        throw new Error(typeof data.error === "string" ? data.error : "Nie udalo sie usunac wydatku");
      }

      const expense = expenses.find((e) => e.id === expenseId);
      if (!expense) return;

      setExpenses((prev) => prev.filter((expense) => expense.id !== expenseId));
      setBudgets((prev) =>
        prev.map((budget) =>
          budget.id === currentBudget.id
            ? {
                ...budget,
                totalSpent: Number((budget.totalSpent - amount).toFixed(2)),
                remaining: Number((budget.remaining + amount).toFixed(2)),
              }
            : budget,
        ),
      );

      // Aktualizuj raporty po usunięciu wydatku
      setReports((prev) => {
        const budgetReports = prev[currentBudget.id] || [];
        const existingCategoryIndex = budgetReports.findIndex((r) => r.categoryId === expense.categoryId);
        
        if (existingCategoryIndex >= 0) {
          const updated = [...budgetReports];
          const newAmount = Number((updated[existingCategoryIndex].amount - amount).toFixed(2));
          
          if (newAmount <= 0) {
            // Usuń kategorię jeśli kwota <= 0
            return {
              ...prev,
              [currentBudget.id]: updated.filter((_, index) => index !== existingCategoryIndex),
            };
          } else {
            // Aktualizuj kwotę
            updated[existingCategoryIndex] = {
              ...updated[existingCategoryIndex],
              amount: newAmount,
            };
            return {
              ...prev,
              [currentBudget.id]: updated.sort((a, b) => b.amount - a.amount),
            };
          }
        }
        
        return prev;
      });
    } catch (error) {
      console.error("Error deleting expense:", error);
      alert((error as Error).message || "Nie udalo sie usunac wydatku");
    }
  };

  const renderOverview = () => {
    const calculateBudgetStats = (budget: BudgetSummary) => {
      const startDate = new Date(budget.startDate);
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      startDate.setHours(0, 0, 0, 0);

      const daysElapsed = Math.floor((today.getTime() - startDate.getTime()) / (1000 * 60 * 60 * 24));
      const daysRemaining = Math.max(0, budget.durationDays - daysElapsed);
      const dailyBudget = daysRemaining > 0 ? budget.remaining / daysRemaining : 0;

      return {
        daysElapsed,
        daysRemaining,
        dailyBudget,
      };
    };

    return (
      <section className="flex flex-col gap-6">
        <div className="rounded-3xl border border-white/10 bg-gradient-to-br from-neutral-900 via-neutral-950 to-black p-6 shadow-2xl shadow-black/30">
          <div className="flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-semibold text-white">Aktualny okres</h2>
              {currentBudget && (
                <span className="rounded-full border border-white/20 bg-white/5 px-3 py-1 text-xs font-medium text-neutral-300">
                  Okres: {currentBudget.durationDays} dni
                </span>
              )}
            </div>
            {currentBudget ? (
              <>
                <div className="grid grid-cols-1 gap-4 text-sm text-neutral-300 sm:grid-cols-2 lg:grid-cols-4">
                  <div className="rounded-2xl border border-white/10 bg-neutral-950/80 p-4 backdrop-blur">
                    <p className="text-neutral-400">Kwota poczatkowa</p>
                    <p className="text-lg font-semibold text-white">{formatCurrency(currentBudget.openingBalance)}</p>
                  </div>
                  <div className="rounded-2xl border border-white/10 bg-neutral-950/80 p-4 backdrop-blur">
                    <p className="text-neutral-400">Wydano</p>
                    <p className="text-lg font-semibold text-white">{formatCurrency(currentBudget.totalSpent)}</p>
                  </div>
                  <div className="rounded-2xl border border-white/10 bg-neutral-950/80 p-4 backdrop-blur">
                    <p className="text-neutral-400">Pozostalo</p>
                    <p className={`text-lg font-semibold ${currentBudget.remaining >= 0 ? "text-emerald-400" : "text-rose-400"}`}>
                      {formatCurrency(currentBudget.remaining)}
                    </p>
                  </div>
                  <div className="rounded-2xl border border-white/10 bg-neutral-950/80 p-4 backdrop-blur">
                    <p className="text-neutral-400">Rozpoczeto</p>
                    <p className="text-lg font-semibold text-white">{formatDate(currentBudget.startDate)}</p>
                  </div>
                </div>

                {(() => {
                  const stats = calculateBudgetStats(currentBudget);
                  return (
                    <div className="mt-4 rounded-2xl border border-white/10 bg-gradient-to-br from-blue-950/30 via-purple-950/30 to-pink-950/30 p-4 backdrop-blur">
                      <div className="grid grid-cols-1 gap-4 text-sm sm:grid-cols-3">
                        <div>
                          <p className="text-neutral-400">Dni uplynelo</p>
                          <p className="text-lg font-semibold text-white">{stats.daysElapsed} / {currentBudget.durationDays}</p>
                        </div>
                        <div>
                          <p className="text-neutral-400">Dni pozostalo</p>
                          <p className={`text-lg font-semibold ${stats.daysRemaining > 0 ? "text-emerald-400" : "text-rose-400"}`}>
                            {stats.daysRemaining}
                          </p>
                        </div>
                        <div>
                          <p className="text-neutral-400">Dzienny budzet</p>
                          <p className={`text-lg font-semibold ${stats.dailyBudget >= 0 ? "text-blue-400" : "text-rose-400"}`}>
                            {formatCurrency(stats.dailyBudget)}
                          </p>
                        </div>
                      </div>
                    </div>
                  );
                })()}
              </>
            ) : (
              <p className="text-sm text-neutral-400">Brak otwartego okresu. Utworz nowy, aby planowac budzet.</p>
            )}

            {currentBudget && (
              <div className="mt-4 flex flex-wrap items-center gap-3">
                <button
                  onClick={() => handleCloseBudget(currentBudget.id)}
                  className="rounded-full bg-rose-500 px-4 py-2 text-sm font-semibold text-white transition hover:bg-rose-400 disabled:cursor-not-allowed"
                  disabled={budgetForm.isSubmitting}
                >
                  {budgetForm.isSubmitting ? "Zamykanie..." : "Zamknij okres"}
                </button>
                <button
                  type="button"
                  onClick={() => setActiveView("reports")}
                  className="rounded-full border border-white/20 px-4 py-2 text-sm font-medium text-white transition hover:bg-white/10"
                >
                  Zobacz raport
                </button>
              </div>
            )}
          </div>
        </div>

        {currentBudget ? (
          <>
            <div className="rounded-3xl border border-white/10 bg-neutral-900 p-6">
              <h3 className="text-lg font-semibold text-white">Dodaj wydatek</h3>
              {categories.length > 0 ? (
                <form className="mt-4 flex flex-col gap-3" onSubmit={handleCreateExpense}>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <label className="flex flex-col gap-2 text-sm text-neutral-300">
                      Kwota (PLN)
                      <input
                        className="rounded-xl border border-white/10 bg-neutral-950 px-4 py-2 text-white outline-none transition focus:border-white/40"
                        value={expenseAmount}
                        onChange={(event) => setExpenseAmount(event.target.value)}
                        required
                        min="0"
                        step="0.01"
                        type="number"
                        disabled={expenseForm.isSubmitting}
                      />
                    </label>
                    <label className="flex flex-col gap-2 text-sm text-neutral-300">
                      Data
                      <input
                        className="rounded-xl border border-white/10 bg-neutral-950 px-4 py-2 text-white outline-none transition focus:border-white/40"
                        type="date"
                        value={expenseDate}
                        max={new Date().toISOString().slice(0, 10)}
                        onChange={(event) => setExpenseDate(event.target.value)}
                        disabled={expenseForm.isSubmitting}
                        required
                      />
                    </label>
                  </div>

                  <label className="flex flex-col gap-2 text-sm text-neutral-300">
                    Kategoria
                    <select
                      className="rounded-xl border border-white/10 bg-neutral-950 px-4 py-2 text-white outline-none transition focus:border-white/40"
                      value={expenseCategoryId}
                      onChange={(event) => setExpenseCategoryId(event.target.value)}
                      required
                      disabled={expenseForm.isSubmitting}
                    >
                      <option value="">Wybierz kategorie</option>
                      {categories.map((category) => (
                        <option key={category.id} value={category.id}>
                          {category.name}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="flex flex-col gap-2 text-sm text-neutral-300">
                    Notatka (opcjonalnie)
                    <textarea
                      className="h-24 rounded-xl border border-white/10 bg-neutral-950 px-4 py-2 text-white outline-none transition focus:border-white/40"
                      value={expenseNote}
                      onChange={(event) => setExpenseNote(event.target.value)}
                      disabled={expenseForm.isSubmitting}
                    />
                  </label>

                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      type="submit"
                      className="rounded-full bg-white px-5 py-2 text-sm font-semibold text-neutral-900 transition hover:bg-neutral-200 disabled:cursor-not-allowed disabled:bg-neutral-400/40 disabled:text-neutral-500"
                      disabled={expenseForm.isSubmitting}
                    >
                      {expenseForm.isSubmitting ? "Zapisywanie..." : "Dodaj"}
                    </button>
                    {expenseForm.error && <p className="text-sm text-rose-400">{expenseForm.error}</p>}
                    {expenseForm.success && <p className="text-sm text-emerald-400">{expenseForm.success}</p>}
                  </div>
                </form>
              ) : (
                <p className="mt-4 text-sm text-neutral-400">Dodaj najpierw kategorie, aby przypisywac wydatki.</p>
              )}
            </div>

            <div className="rounded-3xl border border-white/10 bg-neutral-900 p-6">
              <h4 className="text-sm font-semibold uppercase tracking-wide text-neutral-400">Lista wydatkow</h4>
              {expenses.length === 0 ? (
                <p className="mt-4 text-sm text-neutral-400">Brak wydatkow w aktualnym okresie.</p>
              ) : (
                <div className="mt-4 overflow-x-auto">
                  <table className="min-w-full text-left text-sm text-neutral-300">
                    <thead className="text-xs uppercase tracking-wide text-neutral-500">
                      <tr>
                        <th className="px-4 py-2">Data</th>
                        <th className="px-4 py-2">Kategoria</th>
                        <th className="px-4 py-2">Kwota</th>
                        <th className="px-4 py-2">Notatka</th>
                        <th className="px-4 py-2">Akcje</th>
                      </tr>
                    </thead>
                    <tbody>
                      {expenses.map((expense) => (
                        <tr key={expense.id} className="border-t border-white/5">
                          <td className="px-4 py-2">{formatDate(expense.occurredAt)}</td>
                          <td className="px-4 py-2">{expense.categoryName}</td>
                          <td className="px-4 py-2 font-medium text-white">{formatCurrency(expense.amount)}</td>
                          <td className="px-4 py-2 text-neutral-400">{expense.note || "—"}</td>
                          <td className="px-4 py-2">
                            <button
                              onClick={() => handleDeleteExpense(expense.id, expense.amount)}
                              className="rounded-full border border-white/10 px-3 py-1 text-xs font-semibold text-neutral-300 transition hover:bg-white/10"
                            >
                              Usun
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </>
        ) : (
          <div className="rounded-3xl border border-white/10 bg-neutral-900 p-6">
            <h3 className="text-lg font-semibold text-white">Otworz nowy okres</h3>
            <p className="text-xs text-neutral-500">Podaj kwote wyplaty oraz opcjonalnie nazwe (np. &quot;Styczen 2026&quot;).</p>

            <form className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2" onSubmit={handleCreateBudget}>
              <label className="flex flex-col gap-2 text-sm text-neutral-300">
                Nazwa (opcjonalnie)
                <input
                  className="rounded-xl border border-white/10 bg-neutral-950 px-4 py-2 text-white outline-none transition focus:border-white/40"
                  value={newBudgetName}
                  onChange={(event) => setNewBudgetName(event.target.value)}
                  placeholder="Np. Styczen"
                  disabled={budgetForm.isSubmitting}
                />
              </label>
              <label className="flex flex-col gap-2 text-sm text-neutral-300">
                Kwota poczatkowa (PLN)
                <input
                  className="rounded-xl border border-white/10 bg-neutral-950 px-4 py-2 text-white outline-none transition focus:border-white/40"
                  value={newBudgetOpening}
                  onChange={(event) => setNewBudgetOpening(event.target.value)}
                  placeholder="0.00"
                  type="number"
                  step="0.01"
                  min="0"
                  required
                  disabled={budgetForm.isSubmitting}
                />
              </label>
              <label className="flex flex-col gap-2 text-sm text-neutral-300">
                Dlugosc okresu (dni)
                <input
                  className="rounded-xl border border-white/10 bg-neutral-950 px-4 py-2 text-white outline-none transition focus:border-white/40"
                  value={newBudgetDurationDays}
                  onChange={(event) => setNewBudgetDurationDays(event.target.value)}
                  placeholder="30"
                  type="number"
                  min="1"
                  required
                  disabled={budgetForm.isSubmitting}
                />
              </label>
              <div className="col-span-full flex flex-wrap items-center gap-4">
                <button
                  type="submit"
                  className="rounded-full bg-white px-5 py-2 text-sm font-semibold text-neutral-900 transition hover:bg-neutral-200 disabled:cursor-not-allowed disabled:bg-neutral-400/40 disabled:text-neutral-500"
                  disabled={budgetForm.isSubmitting}
                >
                  {budgetForm.isSubmitting ? "Tworzenie..." : "Otworz okres"}
                </button>
                {budgetForm.error && <p className="text-sm text-rose-400">{budgetForm.error}</p>}
                {budgetForm.success && <p className="text-sm text-emerald-400">{budgetForm.success}</p>}
              </div>
            </form>
          </div>
        )}
      </section>
    );
  };

  const renderCategories = () => (
    <section className="flex flex-col gap-6">
      <div className="rounded-3xl border border-white/10 bg-neutral-900 p-6">
        <h3 className="text-lg font-semibold text-white">Kategorie wydatkow</h3>
        <p className="text-xs text-neutral-500">Stworz liste kategorii, aby latwiej analizowac wydatki.</p>

        <form className="mt-4 flex flex-col gap-3" onSubmit={handleCreateCategory}>
          <input
            className="rounded-xl border border-white/10 bg-neutral-950 px-4 py-2 text-white outline-none transition focus:border-white/40"
            placeholder="Nazwa kategorii"
            value={newCategoryName}
            onChange={(event) => setNewCategoryName(event.target.value)}
            required
            disabled={categoryForm.isSubmitting}
          />
          <textarea
            className="h-24 rounded-xl border border-white/10 bg-neutral-950 px-4 py-2 text-white outline-none transition focus:border-white/40"
            placeholder="Opis (opcjonalnie)"
            value={newCategoryDescription}
            onChange={(event) => setNewCategoryDescription(event.target.value)}
            disabled={categoryForm.isSubmitting}
          />
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="submit"
              className="rounded-full bg-white px-5 py-2 text-sm font-semibold text-neutral-900 transition hover:bg-neutral-200 disabled:cursor-not-allowed disabled:bg-neutral-400/40 disabled:text-neutral-500"
              disabled={categoryForm.isSubmitting}
            >
              {categoryForm.isSubmitting ? "Dodawanie..." : "Dodaj kategorie"}
            </button>
            {categoryForm.error && <p className="text-sm text-rose-400">{categoryForm.error}</p>}
            {categoryForm.success && <p className="text-sm text-emerald-400">{categoryForm.success}</p>}
          </div>
        </form>
      </div>

      <div className="rounded-3xl border border-white/10 bg-neutral-900 p-6">
        <h4 className="text-sm font-semibold uppercase tracking-wide text-neutral-400">Twoje kategorie</h4>
        <ul className="mt-4 flex max-h-72 flex-col gap-2 overflow-y-auto">
          {categories.length === 0 && <li className="text-sm text-neutral-500">Brak kategorii.</li>}
          {categories.map((category) => (
            <li
              key={category.id}
              className="flex items-center justify-between rounded-2xl border border-white/5 bg-neutral-950/70 px-4 py-3 text-sm text-white backdrop-blur"
            >
              <div>
                <p className="font-medium">{category.name}</p>
                {category.description && <p className="text-xs text-neutral-400">{category.description}</p>}
              </div>
              <button
                onClick={() => handleDeleteCategory(category.id)}
                className="rounded-full border border-rose-500/50 px-3 py-1 text-xs font-semibold text-rose-400 transition hover:bg-rose-500/20"
              >
                Usun
              </button>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );

  const renderExpenses = () => (
    <section className="flex flex-col gap-6">
      <div className="rounded-3xl border border-white/10 bg-neutral-900 p-6">
        <h3 className="text-lg font-semibold text-white">Dodaj wydatek</h3>
        {currentBudget ? (
          categories.length > 0 ? (
            <form className="mt-4 flex flex-col gap-3" onSubmit={handleCreateExpense}>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="flex flex-col gap-2 text-sm text-neutral-300">
                  Kwota (PLN)
                  <input
                    className="rounded-xl border border-white/10 bg-neutral-950 px-4 py-2 text-white outline-none transition focus:border-white/40"
                    value={expenseAmount}
                    onChange={(event) => setExpenseAmount(event.target.value)}
                    required
                    min="0"
                    step="0.01"
                    type="number"
                    disabled={expenseForm.isSubmitting}
                  />
                </label>
                <label className="flex flex-col gap-2 text-sm text-neutral-300">
                  Data
                  <input
                    className="rounded-xl border border-white/10 bg-neutral-950 px-4 py-2 text-white outline-none transition focus:border-white/40"
                    type="date"
                    value={expenseDate}
                    max={new Date().toISOString().slice(0, 10)}
                    onChange={(event) => setExpenseDate(event.target.value)}
                    disabled={expenseForm.isSubmitting}
                    required
                  />
                </label>
              </div>

              <label className="flex flex-col gap-2 text-sm text-neutral-300">
                Kategoria
                <select
                  className="rounded-xl border border-white/10 bg-neutral-950 px-4 py-2 text-white outline-none transition focus:border-white/40"
                  value={expenseCategoryId}
                  onChange={(event) => setExpenseCategoryId(event.target.value)}
                  required
                  disabled={expenseForm.isSubmitting}
                >
                  <option value="">Wybierz kategorie</option>
                  {categories.map((category) => (
                    <option key={category.id} value={category.id}>
                      {category.name}
                    </option>
                  ))}
                </select>
              </label>

              <label className="flex flex-col gap-2 text-sm text-neutral-300">
                Notatka (opcjonalnie)
                <textarea
                  className="h-24 rounded-xl border border-white/10 bg-neutral-950 px-4 py-2 text-white outline-none transition focus:border-white/40"
                  value={expenseNote}
                  onChange={(event) => setExpenseNote(event.target.value)}
                  disabled={expenseForm.isSubmitting}
                />
              </label>

              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="submit"
                  className="rounded-full bg-white px-5 py-2 text-sm font-semibold text-neutral-900 transition hover:bg-neutral-200 disabled:cursor-not-allowed disabled:bg-neutral-400/40 disabled:text-neutral-500"
                  disabled={expenseForm.isSubmitting}
                >
                  {expenseForm.isSubmitting ? "Zapisywanie..." : "Dodaj"}
                </button>
                {expenseForm.error && <p className="text-sm text-rose-400">{expenseForm.error}</p>}
                {expenseForm.success && <p className="text-sm text-emerald-400">{expenseForm.success}</p>}
              </div>
            </form>
          ) : (
            <p className="mt-4 text-sm text-neutral-400">Dodaj najpierw kategorie, aby przypisywac wydatki.</p>
          )
        ) : (
          <p className="mt-4 text-sm text-neutral-400">Otworz okres, aby dodawac wydatki.</p>
        )}
      </div>

      <div className="rounded-3xl border border-white/10 bg-neutral-900 p-6">
        <h4 className="text-sm font-semibold uppercase tracking-wide text-neutral-400">Lista wydatkow</h4>
        {expenses.length === 0 ? (
          <p className="mt-4 text-sm text-neutral-400">Brak wydatkow w aktualnym okresie.</p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="min-w-full text-left text-sm text-neutral-300">
              <thead className="text-xs uppercase tracking-wide text-neutral-500">
                <tr>
                  <th className="px-4 py-2">Data</th>
                  <th className="px-4 py-2">Kategoria</th>
                  <th className="px-4 py-2">Kwota</th>
                  <th className="px-4 py-2">Notatka</th>
                  <th className="px-4 py-2">Akcje</th>
                </tr>
              </thead>
              <tbody>
                {expenses.map((expense) => (
                  <tr key={expense.id} className="border-t border-white/5">
                    <td className="px-4 py-2">{formatDate(expense.occurredAt)}</td>
                    <td className="px-4 py-2">{expense.categoryName}</td>
                    <td className="px-4 py-2 font-medium text-white">{formatCurrency(expense.amount)}</td>
                    <td className="px-4 py-2 text-neutral-400">{expense.note || "—"}</td>
                    <td className="px-4 py-2">
                      <button
                        onClick={() => handleDeleteExpense(expense.id, expense.amount)}
                        className="rounded-full border border-white/10 px-3 py-1 text-xs font-semibold text-neutral-300 transition hover:bg-white/10"
                      >
                        Usun
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );

  const renderReports = () => {
    if (budgets.length === 0) {
      return (
        <section className="flex flex-col gap-6">
          <div className="rounded-3xl border border-white/10 bg-neutral-900 p-6 text-sm text-neutral-300">
            Dodaj okres budzetowy, aby generowac raporty.
          </div>
        </section>
      );
    }

    const selectedBudget = budgets.find((budget) => budget.id === selectedReportBudgetId) ?? null;
    const totalForPercentage = totalReportEditable > 0 ? totalReportEditable : totalReportActual;
    const chartData = editableReportData
      .filter((entry) => entry.value > 0)
      .map((entry) => {
        const percentage = totalForPercentage > 0 ? (entry.value / totalForPercentage) * 100 : 0;
        return {
          name: entry.categoryName,
          value: Number(entry.value.toFixed(2)),
          percentage: Number(percentage.toFixed(1)),
          categoryId: entry.categoryId,
        };
      });
    const hasData = chartData.length > 0;
    const difference = Number((totalReportEditable - totalReportActual).toFixed(2));

    return (
      <section className="flex flex-col gap-6">
        <div className="rounded-3xl border border-white/10 bg-neutral-900 p-6">
          <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
            <div>
              <h3 className="text-lg font-semibold text-white">Raport kategorii</h3>
              <p className="text-xs text-neutral-500">Wybierz okres i dostosuj wartości, aby zobaczyć jak zmienia się rozklad.</p>
            </div>
            <select
              className="h-10 rounded-full border border-white/10 bg-neutral-950 px-4 text-sm text-white outline-none transition focus:border-white/40"
              value={selectedReportBudgetId}
              onChange={(event) => setSelectedReportBudgetId(event.target.value)}
            >
              {budgets.map((budget) => (
                <option key={budget.id} value={budget.id}>
                  {budget.name || "Bez nazwy"}
                </option>
              ))}
            </select>
          </div>

          {selectedBudget && (
            <div className="mt-4 grid grid-cols-1 gap-4 text-sm text-neutral-300 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-2xl border border-white/10 bg-neutral-950/70 p-4">
                <p className="text-neutral-400">Status</p>
                <p className="text-lg font-semibold text-white">{selectedBudget.status === "OPEN" ? "Otwarte" : "Zamkniete"}</p>
              </div>
              <div className="rounded-2xl border border-white/10 bg-neutral-950/70 p-4">
                <p className="text-neutral-400">Zakres</p>
                <p className="text-lg font-semibold text-white">
                  {formatDate(selectedBudget.startDate)}
                  {selectedBudget.endDate ? ` – ${formatDate(selectedBudget.endDate)}` : ""}
                </p>
              </div>
              <div className="rounded-2xl border border-white/10 bg-neutral-950/70 p-4">
                <p className="text-neutral-400">Wydano (rzeczywiste)</p>
                <p className="text-lg font-semibold text-white">{formatCurrency(totalReportActual)}</p>
              </div>
              <div className="rounded-2xl border border-white/10 bg-neutral-950/70 p-4">
                <p className="text-neutral-400">Wydano (symulacja)</p>
                <p className={`text-lg font-semibold ${difference > 0 ? "text-rose-400" : difference < 0 ? "text-emerald-400" : "text-white"}`}>
                  {formatCurrency(totalReportEditable)}
                </p>
              </div>
            </div>
          )}
        </div>

        <div className="rounded-3xl border border-white/10 bg-neutral-900 p-6">
          {hasData ? (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <div className="h-[400px] w-full">
                <ResponsiveContainer>
                  <PieChart>
                    <Pie
                      data={chartData}
                      dataKey="value"
                      nameKey="name"
                      innerRadius={70}
                      outerRadius={120}
                      paddingAngle={2}
                      label={false}
                    >
                      {chartData.map((entry, index) => (
                        <Cell key={entry.categoryId} fill={REPORT_COLORS[index % REPORT_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip
                      formatter={(value: number, _name: string, props: { payload?: { name?: string; percentage?: number } }) => {
                        const percentage = props?.payload?.percentage ?? 0;
                        return [`${formatCurrency(value as number)} (${percentage}%)`, props?.payload?.name ?? ""];
                      }}
                      contentStyle={{
                        backgroundColor: "rgba(0, 0, 0, 0.8)",
                        border: "1px solid rgba(255, 255, 255, 0.1)",
                        borderRadius: "8px",
                        padding: "8px",
                      }}
                    />
                    <Legend
                      verticalAlign="bottom"
                      height={36}
                      formatter={(value: string) => {
                        const data = chartData.find((d) => d.name === value);
                        if (!data) return value;
                        return `${value} - ${formatCurrency(data.value)} (${data.percentage}%)`;
                      }}
                      wrapperStyle={{
                        paddingTop: "20px",
                      }}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>

              <div className="flex flex-col gap-4">
                <div className="flex items-center justify-between">
                  <h4 className="text-sm font-semibold uppercase tracking-wide text-neutral-400">Symulacja</h4>
                  <button
                    type="button"
                    onClick={handleReportReset}
                    className="rounded-full border border-white/20 px-3 py-1 text-xs font-semibold text-white transition hover:bg-white/10"
                  >
                    Przywroc rzeczywiste
                  </button>
                </div>
                <ul className="flex flex-col gap-2 text-sm text-neutral-300">
                  {editableReportData.map((entry, index) => (
                    <li
                      key={entry.categoryId}
                      className="flex items-center justify-between rounded-2xl border border-white/5 bg-neutral-950/70 px-3 py-2"
                    >
                      <div className="flex items-center gap-3">
                        <span
                          className="inline-flex h-3 w-3 rounded-full"
                          style={{ backgroundColor: REPORT_COLORS[index % REPORT_COLORS.length] }}
                        />
                        <div className="flex flex-col">
                          <span className="font-medium text-white">{entry.categoryName}</span>
                          <span className="text-xs text-neutral-400">
                            Rzeczywiste: {formatCurrency(activeReportActual.find((item) => item.categoryId === entry.categoryId)?.amount || 0)}
                            {totalForPercentage > 0 && (
                              <> • {((entry.value / totalForPercentage) * 100).toFixed(1)}%</>
                            )}
                          </span>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <input
                          type="number"
                          min={0}
                          step={0.01}
                          value={Number(entry.value.toFixed(2))}
                          onChange={(event) => handleReportValueChange(entry.categoryId, parseFloat(event.target.value))}
                          className="h-9 w-28 rounded-full border border-white/10 bg-neutral-950 px-3 text-right text-sm text-white outline-none transition focus:border-white/40"
                        />
                        <span className="text-xs text-neutral-500">PLN</span>
                      </div>
                    </li>
                  ))}
                </ul>

                <div className="rounded-2xl border border-white/5 bg-neutral-950/70 p-4 text-sm text-neutral-300">
                  <p className="flex items-center justify-between">
                    <span>Łącznie (rzeczywiste)</span>
                    <span className="font-semibold text-white">{formatCurrency(totalReportActual)}</span>
                  </p>
                  <p className="mt-2 flex items-center justify-between">
                    <span>Łącznie (symulacja)</span>
                    <span className={`font-semibold ${difference > 0 ? "text-rose-400" : difference < 0 ? "text-emerald-400" : "text-white"}`}>
                      {formatCurrency(totalReportEditable)}
                    </span>
                  </p>
                  {difference !== 0 && (
                    <p className="mt-2 text-xs text-neutral-400">
                      Różnica względem rzeczywistego: {difference > 0 ? "+" : ""}
                      {formatCurrency(Math.abs(difference))}
                    </p>
                  )}
                </div>
              </div>
            </div>
          ) : (
            <p className="text-sm text-neutral-400">Brak wydatków w wybranym okresie.</p>
          )}
        </div>
      </section>
    );
  };

  const renderHistory = () => (
    <section className="flex flex-col gap-6">
      <div className="rounded-3xl border border-white/10 bg-neutral-900 p-6">
        <h3 className="text-lg font-semibold text-white">Historia okresow</h3>
        {budgets.length === 0 ? (
          <p className="mt-4 text-sm text-neutral-400">Brak okresow budzetowych.</p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="min-w-full text-left text-sm text-neutral-300">
              <thead className="text-xs uppercase tracking-wide text-neutral-500">
                <tr>
                  <th className="px-4 py-2">Okres</th>
                  <th className="px-4 py-2">Status</th>
                  <th className="px-4 py-2">Start</th>
                  <th className="px-4 py-2">Koniec</th>
                  <th className="px-4 py-2">Poczatek</th>
                  <th className="px-4 py-2">Wydano</th>
                  <th className="px-4 py-2">Pozostalo</th>
                </tr>
              </thead>
              <tbody>
                {budgets.map((budget) => (
                  <tr key={budget.id} className="border-t border-white/5">
                    <td className="px-4 py-2 font-medium text-white">{budget.name || "Bez nazwy"}</td>
                    <td className="px-4 py-2">
                      <span
                        className={`rounded-full px-3 py-1 text-xs font-semibold ${
                          budget.status === "OPEN" ? "bg-emerald-500/20 text-emerald-300" : "bg-neutral-700 text-neutral-200"
                        }`}
                      >
                        {budget.status === "OPEN" ? "Otwarte" : "Zamkniete"}
                      </span>
                    </td>
                    <td className="px-4 py-2">{formatDate(budget.startDate)}</td>
                    <td className="px-4 py-2">{budget.endDate ? formatDate(budget.endDate) : "—"}</td>
                    <td className="px-4 py-2">{formatCurrency(budget.openingBalance)}</td>
                    <td className="px-4 py-2">{formatCurrency(budget.totalSpent)}</td>
                    <td className="px-4 py-2">{formatCurrency(budget.remaining)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );

  const renderContent = () => {
    switch (activeView) {
      case "categories":
        return renderCategories();
      case "expenses":
        return renderExpenses();
      case "reports":
        return renderReports();
      case "history":
        return renderHistory();
      case "overview":
      default:
        return renderOverview();
    }
  };

  return (
    <div className="relative flex w-full flex-col gap-6 pb-24">
      <header className="sticky top-0 z-30 flex flex-col gap-4 rounded-3xl border border-white/10 bg-neutral-900/90 p-4 backdrop-blur md:flex-row md:items-center md:justify-between">
        <div>
          <h2 className="text-xl font-semibold text-white">Panel sterowania</h2>
          <p className="text-xs text-neutral-400">Zarzadzaj budzetem, kategoriami i wydatkami w jednym miejscu.</p>
        </div>
        <div className="flex items-center gap-3">
          <nav className="hidden items-center gap-2 md:flex">
            {NAV_ITEMS.map(({ id, label }) => (
              <button
                key={id}
                type="button"
                onClick={() => setActiveView(id)}
                className={`rounded-full px-4 py-2 text-sm font-medium transition ${
                  activeView === id
                    ? "bg-white text-neutral-900"
                    : "border border-white/10 bg-neutral-950/70 text-neutral-300 hover:border-white/30 hover:text-white"
                }`}
              >
                {label}
              </button>
            ))}
          </nav>
          <button
            type="button"
            onClick={() => signOut({ callbackUrl: "/" })}
            className="flex h-9 items-center gap-2 rounded-full border border-white/10 bg-neutral-950 px-4 text-xs font-semibold text-neutral-200 transition hover:border-white/30 hover:text-white"
          >
            <LogOut size={16} />
            Wyloguj
          </button>
        </div>
      </header>

      {renderContent()}

      <nav className="fixed inset-x-0 bottom-4 z-40 mx-auto flex w-[95%] max-w-xl items-center justify-around rounded-2xl border border-white/10 bg-neutral-900/95 px-2 py-2 backdrop-blur md:hidden">
        {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
          const isActive = activeView === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setActiveView(id)}
              className={`flex flex-col items-center gap-1 rounded-xl px-3 py-1 text-xs font-medium transition ${
                isActive ? "text-white" : "text-neutral-400"
              }`}
            >
              <Icon size={18} />
              {label}
            </button>
          );
        })}
      </nav>
    </div>
  );
}

