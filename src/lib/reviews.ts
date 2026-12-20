export type ReviewSource = "CUSTOMER" | "ADMIN";

export interface ReviewView {
  id: string;
  authorName: string;
  authorImage: string | null;
  rating: number;
  comment: string | null;
  source: ReviewSource;
  createdAt: string;
  updatedAt: string;
  /** True when the review belongs to the currently verified Google account. */
  isMine?: boolean;
}

export interface ReviewerPublic {
  name: string;
  email: string;
  picture: string | null;
}

export interface ReviewsResponse {
  reviews: ReviewView[];
  average: number;
  count: number;
}

export function maskEmail(email: string): string {
  const [local, domain] = email.split("@");
  if (!domain) return email;
  const visible = local.slice(0, 1);
  return `${visible}${"•".repeat(Math.max(local.length - 1, 1))}@${domain}`;
}
