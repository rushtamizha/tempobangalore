import {
  BusFront, CalendarCheck2, CalendarRange, CalendarX2, Clock, Cookie, EyeOff, FileText, HandCoins, IdCard, MapPin, MessageCircle,
  MessageSquareText, Phone, ReceiptIndianRupee, Route, ShieldCheck, Star, Users, Wallet, type LucideIcon,
} from "lucide-react";
import type { PageIcon } from "@/modules/content/page-blocks";

/** The icon behind each name the page editor offers for key facts and points. */
export const PAGE_ICON: Record<PageIcon, LucideIcon> = {
  route: Route, clock: Clock, wallet: Wallet, "calendar-check": CalendarCheck2, "calendar-x": CalendarX2, "calendar-range": CalendarRange,
  message: MessageSquareText, chat: MessageCircle, phone: Phone, "id-card": IdCard, star: Star, users: Users, bus: BusFront,
  "map-pin": MapPin, shield: ShieldCheck, "hand-coins": HandCoins, cookie: Cookie, "eye-off": EyeOff, receipt: ReceiptIndianRupee,
  "file-text": FileText,
};
