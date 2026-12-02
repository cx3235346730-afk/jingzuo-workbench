export type RecentVideo = {
  key: string;
  title: string;
  account: string;
  accountId: number | null;
  profileUrl: string | null;
  platform: string;
  published: number | null;
  views: number | null;
  orders: number | null;
  url: string | null;
  cover: string | null;
};
export type VideoPage = { videos: RecentVideo[]; total: number; hasNext: boolean };
export type VideoSort = "display_time" | "views" | "orders";
