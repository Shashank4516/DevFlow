import React, { useState } from "react";
import { Alert, Row, Col, Form, Button, Input, Label } from "reactstrap";
import { Link, useSearchParams } from "react-router-dom";

import NonAuthLayoutWrapper from "../../components/NonAutnLayoutWrapper";
import AuthHeader from "../../components/AuthHeader";
import Loader from "../../components/Loader";

const BACKEND_URL = String(import.meta.env.VITE_BACKEND_URL || "").replace(/\/$/, "");
const MIN_PASSWORD = 8;

/** Opened from the "Reset your DevFlow password" email: /auth-reset-password?token=... */
const ResetPassword = () => {
  const [searchParams] = useSearchParams();
  const token = searchParams.get("token") || "";
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [loading, setLoading] = useState(false);

  const onSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    if (password.length < MIN_PASSWORD) return setError(`Use at least ${MIN_PASSWORD} characters.`);
    if (password !== confirm) return setError("The passwords don't match.");
    setLoading(true);
    try {
      const res = await fetch(`${BACKEND_URL}/auth/reset-password`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, password }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(typeof data?.error === "string" && data.error.includes(" ") ? data.error : "Could not reset your password.");
        return;
      }
      setDone(true);
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <NonAuthLayoutWrapper>
      <Row className="justify-content-center my-auto">
        <Col sm={8} lg={6} xl={5} className="col-xxl-4">
          <div className="py-md-5 py-4">
            <AuthHeader title="Choose a new password" subtitle="Set a new password for your DevFlow account." />

            {!token && <Alert color="danger">This reset link is incomplete. Request a new one.</Alert>}
            {error && <Alert color="danger">{error}</Alert>}
            {done ? (
              <Alert color="success" className="text-center my-4">
                Your password has been changed. <Link to="/auth-login">Sign in</Link>
              </Alert>
            ) : (
              <Form onSubmit={onSubmit} className="position-relative">
                {loading && <Loader />}
                <div className="mb-3">
                  <Label htmlFor="new-password" className="form-label">
                    New password
                  </Label>
                  <Input
                    id="new-password"
                    type="password"
                    autoComplete="new-password"
                    value={password}
                    onChange={e => setPassword(e.target.value)}
                    placeholder={`At least ${MIN_PASSWORD} characters`}
                  />
                </div>
                <div className="mb-3">
                  <Label htmlFor="confirm-password" className="form-label">
                    Confirm new password
                  </Label>
                  <Input
                    id="confirm-password"
                    type="password"
                    autoComplete="new-password"
                    value={confirm}
                    onChange={e => setConfirm(e.target.value)}
                  />
                </div>
                <div className="text-center mt-4">
                  <Button color="primary" className="w-100" type="submit" disabled={!token || loading}>
                    Save new password
                  </Button>
                </div>
              </Form>
            )}
            <div className="mt-5 text-center text-muted">
              <p>
                Link expired? <Link to="/auth-recoverpw" className="fw-medium text-decoration-underline">Send a new one</Link>
              </p>
            </div>
          </div>
        </Col>
      </Row>
    </NonAuthLayoutWrapper>
  );
};

export default ResetPassword;
