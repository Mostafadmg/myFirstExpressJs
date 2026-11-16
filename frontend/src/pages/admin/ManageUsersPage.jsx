import { useState, useEffect } from "react";
import { getAllUsers, setUserBan, changeUserRole } from "../../api/adminApi.js";
import { Sidebar } from "../../components/layout/Sidebar.jsx";
import { Pagination } from "../../components/common/Pagination.jsx";
import { LoadingSpinner } from "../../components/common/LoadingSpinner.jsx";
import { ErrorMessage } from "../../components/common/ErrorMessage.jsx";
import { ROLES } from "../../utils/constants.js";
import { usePagination } from "../../hooks/usePagination.js";

const ADMIN_LINKS = [
  { to: "/admin", label: "Overview" },
  { to: "/admin/users", label: "Manage users" },
  { to: "/admin/listings", label: "Moderate listings" },
];

export function ManageUsersPage() {
  const [users, setUsers] = useState([]);
  const [status, setStatus] = useState("loading");
  const [error, setError] = useState(null);
  const [errorMsg, setErrorMsg] = useState(null);
  const { page, pageSize, totalPages, setTotalPages, nextPage, prevPage } =
    usePagination();

  useEffect(() => {
    load();
  }, [page]);

  function load() {
    setStatus("loading");
    getAllUsers(page, pageSize)
      .then((data) => {
        setUsers(data.users);
        setTotalPages(data.totalPages || 1);
        setStatus("success");
      })
      .catch((err) => {
        setError(err);
        setStatus("error");
      });
  }

  async function handleBan(userId, isBanned) {
    setErrorMsg(null);
    try {
      await setUserBan(userId, isBanned);
    } catch (error) {
      setErrorMsg(error.message);
    }

    load();
  }

  async function handleRoleChange(userId, role) {
    try {
      setErrorMsg(null);
      await changeUserRole(userId, role);
    } catch (error) {
      setErrorMsg(error.message);
    }

    load();
  }

  return (
    <div className="page split">
      <Sidebar links={ADMIN_LINKS} />
      <div>
        <p className="eyebrow">Admin</p>
        <h1>Manage users</h1>
        {status === "loading" && <LoadingSpinner />}
        {status === "error" && <ErrorMessage error={error} />}
        {errorMsg && (
          <div style={{ marginBottom: "1rem" }}>
            <ErrorMessage error={errorMsg} />
          </div>
        )}
        {status === "success" && (
          <>
            <div className="stack">
              {users.map((user) => (
                <div key={user.id} className="card item-row">
                  <span>
                    <strong>{user.name}</strong>{" "}
                    <span className="muted">{user.email}</span>
                  </span>
                  <div className="select-wrap role-select">
                    <select
                      aria-label={`Change role for ${user.name}`}
                      value={user.role}
                      onChange={(e) => handleRoleChange(user.id, e.target.value)}
                    >
                      {Object.values(ROLES).map((role) => (
                        <option key={role} value={role}>
                          {role}
                        </option>
                      ))}
                    </select>
                  </div>
                  <span className={`badge ${user.isBanned ? "cancelled" : "completed"}`}>
                    {user.isBanned ? "Banned" : "Active"}
                  </span>
                  <button
                    className={`btn ${user.isBanned ? "secondary" : "danger"}`}
                    onClick={() => handleBan(user.id, !user.isBanned)}
                  >
                    {user.isBanned ? "Unban" : "Ban"}
                  </button>
                </div>
              ))}
            </div>
            <Pagination
              page={page}
              totalPages={totalPages}
              onPrev={prevPage}
              onNext={nextPage}
            />
          </>
        )}
      </div>
    </div>
  );
}
