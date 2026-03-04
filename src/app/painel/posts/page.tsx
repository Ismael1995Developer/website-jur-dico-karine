import PostsManager from "@/components/painel/PostsManager";
import { requireApprovedSession } from "@/lib/auth/session-helpers";

export default async function PainelPostsPage() {
  await requireApprovedSession();
  return <PostsManager />;
}
