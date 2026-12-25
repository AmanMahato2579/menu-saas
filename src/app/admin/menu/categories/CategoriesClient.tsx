"use client";

import { useState, useTransition, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import type { Resolver } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { useToast } from "@/components/ui/toast";
import { Pencil, Trash2, Plus, Loader2, X, GripVertical } from "lucide-react";
import { DragGhost, usePointerReorder, type PointerDragState, type PointerOverState } from "@/hooks/use-pointer-reorder";
import { reorderList } from "@/lib/reorder";

const categorySchema = z.object({
  name: z.string().min(1, "Name is required").max(50),
  description: z.string().optional(),
  isActive: z.boolean().default(true),
});

type CategoryForm = z.infer<typeof categorySchema>;

interface Category {
  id: string;
  name: string;
  description: string | null;
  isActive: boolean;
  _count: { menuItems: number };
}

interface Props {
  categories: Category[];
}

export default function CategoriesClient({ categories: initialCategories }: Props) {
  const router = useRouter();
  const { toast } = useToast();
  const [, startTransition] = useTransition();
  const [cats, setCats] = useState<Category[]>(initialCategories);
  const [prevInitial, setPrevInitial] = useState(initialCategories);
  if (prevInitial !== initialCategories) {
    setPrevInitial(initialCategories);
    setCats(initialCategories);
  }
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const formRef = useRef<HTMLDivElement | null>(null);

  const persistOrder = async (ordered: Category[]) => {
    const res = await fetch("/api/admin/menu/categories/reorder", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ order: ordered.map((c) => c.id) }),
    });
    if (!res.ok) {
      setCats(initialCategories);
      toast({ title: "Error", variant: "destructive", description: "Could not save category order." });
      return;
    }
    toast({ title: "Category order saved", variant: "success" });
    startTransition(() => router.refresh());
  };

  const handleDrop = (current: PointerDragState, drop: PointerOverState) => {
    if (current.kind !== "category") return;
    const next = reorderList(cats, (c) => c.id, current.id, drop.id, drop.before);
    if (next !== cats) {
      setCats(next);
      void persistOrder(next);
    }
  };
  const { drag, over, ghostPos, gripProps } = usePointerReorder(handleDrop);

  // Support deep-linking into the edit form (e.g. /admin/menu/categories?edit=<id>).
  useEffect(() => {
    const editId = new URLSearchParams(window.location.search).get("edit");
    if (!editId) return;
    const cat = initialCategories.find((c) => c.id === editId);
    if (cat) {
      setEditingId(cat.id);
      setShowForm(true);
      reset({
        name: cat.name,
        description: cat.description ?? "",
        isActive: cat.isActive,
      });
      setTimeout(() => formRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" }), 50);
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const {
    register,
    handleSubmit,
    reset,
    setValue,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<CategoryForm>({
    resolver: zodResolver(categorySchema) as unknown as Resolver<CategoryForm>,
    defaultValues: { isActive: true },
  });

  const isActive = watch("isActive");

  const startEdit = (cat: Category) => {
    setEditingId(cat.id);
    setShowForm(true);
    reset({
      name: cat.name,
      description: cat.description ?? "",
      isActive: cat.isActive,
    });
  };

  const cancelForm = () => {
    setShowForm(false);
    setEditingId(null);
    reset({ isActive: true });
  };

  const onSubmit = async (data: CategoryForm) => {
    const url = editingId
      ? `/api/admin/menu/categories/${editingId}`
      : "/api/admin/menu/categories";
    const method = editingId ? "PATCH" : "POST";

    const res = await fetch(url, {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    });

    if (res.ok) {
      toast({ title: editingId ? "Category updated" : "Category created", variant: "success" });
      cancelForm();
      startTransition(() => router.refresh());
    } else {
      const err = await res.json();
      toast({ title: "Error", variant: "destructive", description: err.error ?? "Something went wrong" });
    }
  };

  const deleteCategory = async (id: string) => {
    if (!confirm("Delete this category? All menu items in it will also be deleted.")) return;
    const res = await fetch(`/api/admin/menu/categories/${id}`, { method: "DELETE" });
    if (res.ok) {
      toast({ title: "Category deleted", variant: "success" });
      startTransition(() => router.refresh());
    } else {
      toast({ title: "Error", variant: "destructive", description: "Could not delete." });
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
      {/* Left: List */}
      <div className="lg:col-span-2 space-y-3">
        {cats.length === 0 ? (
          <Card className="border-dashed">
            <CardContent className="py-12 text-center text-muted-foreground">
              No categories yet. Create your first one →
            </CardContent>
          </Card>
        ) : (
          cats.map((cat) => {
            const catOver = over && drag?.kind === "category" && over.id === cat.id ? over : null;
            return (
            <Card
              key={cat.id}
              data-row-kind="category"
              data-row-id={cat.id}
              className={`relative hover:shadow-md transition-shadow ${catOver ? "ring-2 ring-orange-400 bg-muted/40" : ""}`}
            >
              <CardContent className="flex items-center gap-4 py-4 px-5">
                <span {...gripProps("category", cat.id, undefined, cat.name)}>
                  <GripVertical className="w-4 h-4" />
                </span>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <p className="font-semibold text-foreground">{cat.name}</p>
                    <Badge variant={cat.isActive ? "success" : "secondary"}>
                      {cat.isActive ? "Active" : "Inactive"}
                    </Badge>
                  </div>
                  {cat.description && (
                    <p className="text-sm text-muted-foreground truncate">{cat.description}</p>
                  )}
                  <p className="text-xs text-muted-foreground mt-0.5">
                    {cat._count.menuItems} items
                  </p>
                </div>
                <div className="flex gap-1 shrink-0">
                  <button
                    onClick={() => startEdit(cat)}
                    className="p-2 rounded-md hover:bg-muted text-muted-foreground hover:text-foreground"
                  >
                    <Pencil className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => deleteCategory(cat.id)}
                    className="p-2 rounded-md hover:bg-[#FEE2E2] text-muted-foreground hover:text-[#DC2626]"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </CardContent>
            </Card>
          );
          })
        )}

        {!showForm && (
          <Button
            onClick={() => setShowForm(true)}
            variant="outline"
            className="w-full border-dashed border-2 h-12 text-muted-foreground hover:border-orange-400 hover:text-primary-text"
          >
            <Plus className="w-4 h-4 mr-2" />
            Add Category
          </Button>
        )}
      </div>

      {/* Right: Form */}
      {showForm && (
        <div className="lg:col-span-1" ref={formRef}>
          <Card className="sticky top-6">
            <CardHeader className="pb-4">
              <div className="flex items-center justify-between">
                <CardTitle className="text-base">
                  {editingId ? "Edit Category" : "New Category"}
                </CardTitle>
                <button onClick={cancelForm} className="text-muted-foreground hover:text-muted-foreground">
                  <X className="w-4 h-4" />
                </button>
              </div>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="cat-name">Name *</Label>
                  <Input id="cat-name" placeholder="e.g. Featured, Packages, Essentials" {...register("name")} />
                  {errors.name && <p className="text-[#DC2626] text-xs">{errors.name.message}</p>}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="cat-desc">Description</Label>
                  <Input id="cat-desc" placeholder="Optional description" {...register("description")} />
                </div>

                <div className="flex items-center justify-between">
                  <Label>Active</Label>
                  <Switch
                    checked={isActive}
                    onCheckedChange={(val) => setValue("isActive", val)}
                  />
                </div>

                <div className="flex gap-2 pt-2">
                  <Button
                    type="submit"
                    className="flex-1 bg-primary text-primary-foreground hover:bg-primary/90"
                    disabled={isSubmitting}
                  >
                    {isSubmitting ? <Loader2 className="w-4 h-4 animate-spin" /> : "Save"}
                  </Button>
                  <Button type="button" variant="outline" onClick={cancelForm}>
                    Cancel
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        </div>
      )}
      <DragGhost drag={drag} ghostPos={ghostPos} />
    </div>
  );
}
