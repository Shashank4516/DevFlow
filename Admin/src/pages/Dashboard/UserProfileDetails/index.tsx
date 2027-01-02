import React, { useEffect } from "react";
import classnames from "classnames";
import { createSelector } from "reselect";

import { useRedux } from "../../../hooks/index";
import {
  toggleUserDetailsTab,
  toggleFavouriteContact,
  getChatUserDetails,
} from "../../../redux/actions";

import { SkeletonDetails } from "../../../components/Skeleton";
import { useIsSwitchingChat } from "../../../hooks";
import GroupInfo from "./GroupInfo";
import ContactInfo from "./ContactInfo";

interface IndexProps {
  isChannel: boolean;
}

/** The side panel beside a conversation. Calls and archiving live in the chat header. */
const Index = ({ isChannel }: IndexProps) => {
  const { dispatch, useAppSelector } = useRedux();

  const chatState = createSelector(
    (state: any) => state.Chats,
    state => ({
      chatUserDetails: state.chatUserDetails,
      isOpenUserDetails: state.isOpenUserDetails,
      isFavouriteContactToggled: state.isFavouriteContactToggled,
    }),
  );
  const { chatUserDetails, isOpenUserDetails, isFavouriteContactToggled } =
    useAppSelector(chatState);

  const isSwitching = useIsSwitchingChat();

  useEffect(() => {
    if (isFavouriteContactToggled) {
      dispatch(getChatUserDetails(chatUserDetails.id));
    }
  }, [dispatch, isFavouriteContactToggled, chatUserDetails.id]);

  const onCloseUserDetails = () => dispatch(toggleUserDetailsTab(false));
  const onToggleFavourite = () => dispatch(toggleFavouriteContact(chatUserDetails.id));

  return (
    <div
      className={classnames("user-profile-sidebar ws-detail-sidebar", {
        "d-block": isOpenUserDetails,
        "group-info-sidebar": isChannel,
        "contact-info-sidebar": !isChannel,
      })}
    >
      {isSwitching && <SkeletonDetails />}
      {isChannel ? (
        <GroupInfo chatUserDetails={chatUserDetails} />
      ) : (
        <div className="position-relative h-100">
          <ContactInfo
            chatUserDetails={chatUserDetails}
            onClose={onCloseUserDetails}
            onToggleFavourite={onToggleFavourite}
          />
        </div>
      )}
    </div>
  );
};

export default Index;
