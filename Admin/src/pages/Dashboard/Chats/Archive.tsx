import React from "react";

// component
import ChatUser from "./ChatUser";
import ChatChannel from "./ChatChannel";

interface ArchiveProps {
  archiveContacts: any;
  selectedChat: string | number;
  onSelectChat: (id: number | string) => void;
}
const Archive = ({
  archiveContacts,
  selectedChat,
  onSelectChat,
}: ArchiveProps) => {
  return (
    <section className="om-chats__section">
      <h5 className="om-chats__label">Archived</h5>
        <ul className="om-chats__list">
          {(archiveContacts || []).map((chat: any, key: number) => {
            if (chat.isChannel) {
              return (
                <ChatChannel
                  channel={chat}
                  key={key}
                  selectedChat={selectedChat}
                  onSelectChat={onSelectChat}
                />
              );
            } else {
              return (
                <ChatUser
                  user={chat}
                  key={key}
                  selectedChat={selectedChat}
                  onSelectChat={onSelectChat}
                />
              );
            }
          })}
        </ul>
      {!archiveContacts?.length && <p className="om-empty">No archived chats.</p>}
    </section>
  );
};

export default Archive;
