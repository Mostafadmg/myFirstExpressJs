// Authorization gate. Must run AFTER requireAuth, which loads req.currentUser
// (fresh from the database, so a demoted admin loses access immediately).
export function requireAdmin(req, res, next) {
  if (!req.currentUser) {
    return res.status(401).json({ message: "You must be logged in" });
  }

  if (req.currentUser.role !== "admin") {
    return res.status(403).json({ message: "Admin access required" });
  }

  return next();
}
