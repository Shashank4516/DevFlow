import React from "react";

// router
import { Link } from "react-router-dom";

// validations
import { yupResolver } from "@hookform/resolvers/yup";
import * as yup from "yup";
import { useForm } from "react-hook-form";

// hooks
// import { useProfile } from "../../hooks";

// components
import AuthSplitLayout from "../../components/AuthSplitLayout";
import AuthField from "../../components/AuthField";
import Logo from "../../components/Logo";

interface LockScreenProps {}
const LockScreen = (props: LockScreenProps) => {
  const resolver = yupResolver(
    yup.object().shape({
      password: yup.string().required("Enter your password."),
    })
  );

  const defaultValues: any = {};

  const methods = useForm({ defaultValues, resolver });
  const {
    handleSubmit,
    register,
    formState: { errors },
  } = methods;

  const onSubmitForm = (values: object) => {
    // console.log(values);
  };

  // const { userProfile, loading } = useProfile();

  return (
    <AuthSplitLayout>
      <div className="auth-card__header auth-card__header--tight">
        <Logo size={48} title="DevFlow" className="auth-card__logo" />
        <h1 className="auth-card__title">DevFlow is locked</h1>
        <p className="auth-card__subtitle">Enter your password to unlock the screen.</p>
      </div>

      <form className="auth-card__form" onSubmit={handleSubmit(onSubmitForm)} noValidate>
        <div className="auth-card__fields">
          <AuthField
            id="password"
            label="Password"
            type="password"
            autoComplete="current-password"
            {...register("password")}
            error={errors.password?.message as string | undefined}
          />
        </div>
        <button type="submit" className="auth-pill auth-pill--primary auth-card__submit">
          Unlock
        </button>
      </form>

      <p className="auth-card__footer">
        Not you?
        <Link to="/auth-login" className="auth-card__footer-link">
          Sign in
        </Link>
      </p>
    </AuthSplitLayout>
  );
};

export default LockScreen;
