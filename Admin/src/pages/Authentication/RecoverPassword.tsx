import React from "react";

// hooks
import { useRedux } from "../../hooks/index";

// router
import { Link, Navigate } from "react-router-dom";

// validations
import { yupResolver } from "@hookform/resolvers/yup";
import * as yup from "yup";
import { useForm } from "react-hook-form";

// hooks
import { useProfile } from "../../hooks";

//actions
import { userForgetPassword } from "../../redux/actions";

// components
import AuthSplitLayout from "../../components/AuthSplitLayout";
import AuthField from "../../components/AuthField";
import Logo from "../../components/Logo";
import { createSelector } from "reselect";
interface RecoverPasswordProps {}
const RecoverPassword = (props: RecoverPasswordProps) => {
  // global store
  const { dispatch, useAppSelector } = useRedux();

  // const { forgetError, forgetSuccessMsg, forgetPassLoading } = useAppSelector(
  //   state => ({
  //     forgetError: state.ForgetPassword.forgetError,
  //     forgetSuccessMsg: state.ForgetPassword.forgetSuccessMsg,
  //     forgetPassLoading: state.ForgetPassword.loading,
  //   })
  // );


  const errorData = createSelector(
    (state : any) => state.ForgetPassword,
    (state) => ({
      forgetError: state.forgetError,
      forgetSuccessMsg: state.forgetSuccessMsg,
      forgetPassLoading: state.loading,

    })
  );
  // Inside your component
  const { forgetError,forgetSuccessMsg ,forgetPassLoading} = useAppSelector(errorData);

  const resolver = yupResolver(
    yup.object().shape({
      email: yup
        .string()
        .email("Enter a valid email address.")
        .required("Enter your email."),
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
    dispatch(userForgetPassword(values));
  };

  const { userProfile, loading } = useProfile();
  if (userProfile && !loading) {
    return <Navigate to={{ pathname: "/dashboard" }} />;
  }

  return (
    <AuthSplitLayout>
      <div className="auth-card__header auth-card__header--tight">
        <Logo size={48} title="DevFlow" className="auth-card__logo" />
        <h1 className="auth-card__title">Reset your password</h1>
        <p className="auth-card__subtitle">Enter your email and we will send you a link to choose a new password.</p>
      </div>

      {forgetError && (
        <p className="auth-card__notice auth-card__notice--error" role="alert">
          {forgetError}
        </p>
      )}
      {forgetSuccessMsg && (
        <p className="auth-card__notice auth-card__notice--success" role="status">
          {forgetSuccessMsg}
        </p>
      )}

      <form className="auth-card__form" onSubmit={handleSubmit(onSubmitForm)} noValidate>
        <div className="auth-card__fields">
          <AuthField
            id="email"
            label="Email"
            type="email"
            autoComplete="email"
            placeholder="e.g., name@company.com"
            {...register("email")}
            error={errors.email?.message as string | undefined}
          />
        </div>
        <button type="submit" className="auth-pill auth-pill--primary auth-card__submit" disabled={forgetPassLoading}>
          {forgetPassLoading ? "Sending..." : "Send reset link"}
        </button>
      </form>

      <p className="auth-card__footer">
        Remember it?
        <Link to="/auth-login" className="auth-card__footer-link">
          Sign in
        </Link>
      </p>
    </AuthSplitLayout>
  );
};

export default RecoverPassword;
