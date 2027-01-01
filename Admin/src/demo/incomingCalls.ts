/**
 * Live calling is off in the demo, so a call is made by hand there:
 * Option/Alt + C for a call from a person, Option/Alt + G for one from a group.
 */
import { DEMO_USER_ID, demoChannels, demoFriends } from "./demoData";

const callerDetails = (id: number) => {
  const friend = demoFriends().find(person => Number(person.id) === id);
  return {
    id: String(id),
    firstName: friend?.firstName,
    lastName: friend?.lastName,
    displayName: `${friend?.firstName} ${friend?.lastName}`,
    profileImage: friend?.profileImage,
  };
};

const onShortcut = (code: string, run: () => void) => {
  const onKeyDown = (event: KeyboardEvent) => {
    if (!event.altKey || event.code !== code) return;
    event.preventDefault();
    run();
  };
  window.addEventListener("keydown", onKeyDown);
  return () => window.removeEventListener("keydown", onKeyDown);
};

export const onDemoCall = (ring: (call: any) => void) =>
  onShortcut("KeyC", () =>
    ring({
      id: `demo-call-${Date.now()}`,
      callerId: "9002",
      receiverId: String(DEMO_USER_ID),
      caller: callerDetails(9002),
      status: "ringing",
    }),
  );

export const onDemoGroupCall = (ring: (call: any) => void) =>
  onShortcut("KeyG", () => {
    const [channel] = demoChannels();
    ring({
      id: `demo-group-call-${Date.now()}`,
      channelId: channel.id,
      channelName: channel.name,
      callerId: "9003",
      caller: callerDetails(9003),
      participants: channel.memberIds.map(String),
      status: "ringing",
    });
  });
