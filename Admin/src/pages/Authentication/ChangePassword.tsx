import React from "react";
import { Link } from "react-router-dom";

// hooks
import { useRedux } from "../../hooks/index";
import { createSelector } from "reselect";
// validations
import { yupResolver } from "@hookform/resolvers/yup";
import * as yup from "yup";
import { useForm } from "react-hook-form";

// // hooks
// import { useProfile } from "../../hooks";

//actions
import { userChangePassword } from "../../redux/actions";

// components
import AuthSplitLayout from "../../components/AuthSplitLayout";
import AuthField from "../../components/AuthField";
import Logo from "../../components/Logo";

interface ChangePasswordProps {}
const ChangePassword = (props: ChangePasswordProps) => {
  // global store
  const { dispatch, useAppSelector } = useRedux();

  // const { changepasswordError, passwordChanged, changePassLoading } =
  //   useAppSelector(state => ({
  //     passwordChanged: state.ForgetPassword.passwordChanged,
  //     changepasswordError: state.ForgetPassword.changepasswordError,
  //     changePassLoading: state.ForgetPassword.loading,
  //   }));


  const errorData = createSelector(
    (state : any) => state.ForgetPassword,
    (state) => ({
      passwordChanged: state.passwordChanged,
      changepasswordError: state.changepasswordError,
      changePassLoading: state.loading,
    })
  );
  // Inside your component
  const { passwordChanged,changepasswordError,changePassLoading} = useAppSelector(errorData);

  const resolver = yupResolver(
    yup.object().shape({
      oldPassword: yup.string().required("Enter your current password."),
      password: yup.string().required("Enter a new password."),
      confirmpassword: yup
        .string()
        .oneOf([yup.ref("password")], "The passwords don't match.")
        .required("Enter the new password again."),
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
    dispatch(userChangePassword(values));
  };

  // const { userProfile, loading } = useProfile();

  return (
    <AuthSplitLayout>
      <div className="auth-card__header auth-card__header--tight">
        <Logo size={48} title="DevFlow" className="auth-card__logo" />
        <h1 className="auth-card__title">Change your password</h1>
        <p className="auth-card__subtitle">Enter your current password, then choose a new one.</p>
      </div>

      {changepasswordError && (
        <p className="auth-card__notice auth-card__notice--error" role="alert">
          {changepasswordError}
        </p>
      )}
      {passwordChanged && (
        <p className="auth-card__notice auth-card__notice--success" role="status">
          Your password has been changed.
        </p>
      )}

      <form className="auth-card__form" onSubmit={handleSubmit(onSubmitForm)} noValidate>
        <div className="auth-card__fields">
          <AuthField
            id="oldPassword"
            label="Current password"
            type="password"
            autoComplete="current-password"
            {...register("oldPassword")}
            error={errors.oldPassword?.message as string | undefined}
          />
          <AuthField
            id="password"
            label="New password"
            type="password"
            autoComplete="new-password"
            {...register("password")}
            error={errors.password?.message as string | undefined}
          />
          <AuthField
            id="confirmpassword"
            label="Confirm new password"
            type="password"
            autoComplete="new-password"
            {...register("confirmpassword")}
            error={errors.confirmpassword?.message as string | undefined}
          />
        </div>
        <button type="submit" className="auth-pill auth-pill--primary auth-card__submit" disabled={changePassLoading}>
          {changePassLoading ? "Saving..." : "Save new password"}
        </button>
      </form>

      <p className="auth-card__footer">
        Changed your mind?
        <Link to="/dashboard" className="auth-card__footer-link">
          Back to DevFlow
        </Link>
      </p>
    </AuthSplitLayout>
  );
};

export default ChangePassword;
