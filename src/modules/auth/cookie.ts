// Admin session cookie names, kept free of Node imports so the edge middleware can use them.
// The session cookie is sent site-wide (path "/") so /api/admin routes (PDFs, exports, image upload signing) receive
// it; httpOnly and SameSite=Strict keep other sites from using it. The old cookie was limited to /admin, which kept
// those API routes from ever seeing a signed-in admin; the middleware moves existing sessions to the new cookie.
export const ADMIN_COOKIE = "tib_admin_s";
export const LEGACY_ADMIN_COOKIE = "tib_admin";
export const SESSION_SECONDS = 12 * 60 * 60;
