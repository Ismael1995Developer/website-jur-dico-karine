"use client";

import { FormEvent, useEffect, useState } from "react";

interface ManagedPost {
  id: number;
  slug: string;
  title: string;
  excerpt: string;
  content: string;
  category: string;
  tags: string[];
  imageUrl: string;
  readTime: string;
  featured: boolean;
  status: "draft" | "published";
  createdAt: string;
}

const emptyForm = {
  title: "",
  excerpt: "",
  content: "",
  category: "direitos-cidadao",
  tags: "",
  imageUrl: "",
  readTime: "5 min",
  featured: false,
  status: "draft" as "draft" | "published",
};

export default function PostsManager() {
  const [posts, setPosts] = useState<ManagedPost[]>([]);
  const [loading, setLoading] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [form, setForm] = useState(emptyForm);

  async function loadPosts() {
    setLoading(true);
    try {
      const response = await fetch("/api/blog/posts", {
        cache: "no-store",
      });
      const result = await response.json();
      if (!response.ok || !result.success) {
        throw new Error(result.message || "Erro ao carregar posts.");
      }
      setPosts(result.data || []);
    } catch (error) {
      setFeedback(error instanceof Error ? error.message : "Erro inesperado.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadPosts();
  }, []);

  async function handleCreatePost(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFeedback("");

    try {
      const response = await fetch("/api/blog/posts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: form.title,
          excerpt: form.excerpt,
          content: form.content,
          category: form.category,
          tags: form.tags
            .split(",")
            .map((tag) => tag.trim())
            .filter(Boolean),
          imageUrl: form.imageUrl,
          readTime: form.readTime,
          featured: form.featured,
          status: form.status,
        }),
      });
      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Falha ao criar post.");
      }

      setForm(emptyForm);
      setFeedback("Post criado com sucesso.");
      await loadPosts();
    } catch (error) {
      setFeedback(error instanceof Error ? error.message : "Erro inesperado.");
    }
  }

  async function handleDelete(id: number) {
    if (!window.confirm("Confirma exclusão deste post?")) return;

    try {
      const response = await fetch(`/api/blog/posts/${id}`, {
        method: "DELETE",
      });
      const result = await response.json();
      if (!response.ok || !result.success) {
        throw new Error(result.message || "Falha ao excluir.");
      }
      setFeedback("Post removido com sucesso.");
      await loadPosts();
    } catch (error) {
      setFeedback(error instanceof Error ? error.message : "Erro inesperado.");
    }
  }

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-bold text-primary-dark">
          Gestão de Posts
        </h1>
        <p className="text-sm text-gray-600 mt-1">
          Crie conteúdo e publique no blog com persistência SQL.
        </p>
      </header>

      {feedback ? (
        <div className="rounded-lg border border-yellow-200 bg-yellow-50 text-yellow-800 px-4 py-3 text-sm">
          {feedback}
        </div>
      ) : null}

      <section className="bg-white border border-gray-200 rounded-xl p-5">
        <h2 className="text-lg font-semibold text-primary-dark mb-4">
          Novo post
        </h2>
        <form
          onSubmit={handleCreatePost}
          className="grid grid-cols-1 md:grid-cols-2 gap-4"
        >
          <input
            type="text"
            required
            value={form.title}
            onChange={(event) =>
              setForm((prev) => ({ ...prev, title: event.target.value }))
            }
            placeholder="Título"
            className="rounded-lg border border-gray-300 px-4 py-3"
          />
          <input
            type="text"
            required
            value={form.category}
            onChange={(event) =>
              setForm((prev) => ({ ...prev, category: event.target.value }))
            }
            placeholder="Categoria"
            className="rounded-lg border border-gray-300 px-4 py-3"
          />
          <input
            type="text"
            required
            value={form.readTime}
            onChange={(event) =>
              setForm((prev) => ({ ...prev, readTime: event.target.value }))
            }
            placeholder="Tempo de leitura"
            className="rounded-lg border border-gray-300 px-4 py-3"
          />
          <input
            type="text"
            value={form.tags}
            onChange={(event) =>
              setForm((prev) => ({ ...prev, tags: event.target.value }))
            }
            placeholder="Tags separadas por vírgula"
            className="rounded-lg border border-gray-300 px-4 py-3"
          />
          <input
            type="url"
            value={form.imageUrl}
            onChange={(event) =>
              setForm((prev) => ({ ...prev, imageUrl: event.target.value }))
            }
            placeholder="URL da imagem (opcional)"
            className="md:col-span-2 rounded-lg border border-gray-300 px-4 py-3"
          />
          <textarea
            required
            value={form.excerpt}
            onChange={(event) =>
              setForm((prev) => ({ ...prev, excerpt: event.target.value }))
            }
            placeholder="Resumo"
            rows={3}
            className="md:col-span-2 rounded-lg border border-gray-300 px-4 py-3"
          />
          <textarea
            required
            value={form.content}
            onChange={(event) =>
              setForm((prev) => ({ ...prev, content: event.target.value }))
            }
            placeholder="Conteúdo do post"
            rows={8}
            className="md:col-span-2 rounded-lg border border-gray-300 px-4 py-3"
          />
          <div className="flex items-center gap-6 md:col-span-2">
            <label className="inline-flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={form.featured}
                onChange={(event) =>
                  setForm((prev) => ({
                    ...prev,
                    featured: event.target.checked,
                  }))
                }
              />
              Post em destaque
            </label>
            <label className="inline-flex items-center gap-2 text-sm">
              <span>Status:</span>
              <select
                value={form.status}
                onChange={(event) =>
                  setForm((prev) => ({
                    ...prev,
                    status: event.target.value as "draft" | "published",
                  }))
                }
                className="rounded-md border border-gray-300 px-2 py-1"
              >
                <option value="draft">Rascunho</option>
                <option value="published">Publicado</option>
              </select>
            </label>
          </div>
          <button
            type="submit"
            className="md:col-span-2 rounded-lg bg-primary text-white py-3 font-semibold hover:bg-primary-dark transition-colors"
          >
            Salvar post
          </button>
        </form>
      </section>

      <section className="bg-white border border-gray-200 rounded-xl p-5">
        <h2 className="text-lg font-semibold text-primary-dark mb-4">
          Posts cadastrados
        </h2>
        {loading ? (
          <p className="text-sm text-gray-600">Carregando...</p>
        ) : posts.length === 0 ? (
          <p className="text-sm text-gray-600">Nenhum post cadastrado.</p>
        ) : (
          <div className="space-y-3">
            {posts.map((post) => (
              <article
                key={post.id}
                className="border border-gray-200 rounded-lg p-4 flex flex-col md:flex-row md:items-center md:justify-between gap-3"
              >
                <div>
                  <p className="font-semibold text-primary-dark">
                    {post.title}
                  </p>
                  <p className="text-xs text-gray-500">
                    {post.category} • {post.status} •{" "}
                    {new Date(post.createdAt).toLocaleString("pt-BR")}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleDelete(post.id)}
                  className="rounded-md px-3 py-2 text-sm font-semibold bg-red-600 text-white"
                >
                  Excluir
                </button>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
