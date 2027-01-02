import { useEffect, useState } from "react";
import { useSelector } from "react-redux";

/** True until the chat lists have been asked for and answered once. Later refreshes don't count. */
export const useIsFirstChatsLoad = () => {
  const isAnswered = useSelector(
    ({ Chats }: any) =>
      Chats.getFavouritesLoading === false &&
      Chats.getDirectMessagesLoading === false &&
      Chats.getChannelsLoading === false,
  );
  const [isFirst, setIsFirst] = useState(true);
  useEffect(() => {
    if (isAnswered) setIsFirst(false);
  }, [isAnswered]);
  return isFirst && !isAnswered;
};

/** True after picking another chat, while the details in the store are still the last one's. */
export const useIsSwitchingChat = () =>
  useSelector(
    ({ Chats }: any) =>
      Chats.selectedChat != null &&
      !!Chats.getUserDetailsLoading &&
      String(Chats.chatUserDetails?.id) !== String(Chats.selectedChat),
  );
