import { afterEach, describe, expect, it, vi } from "vitest";
import { deleteAuraAIConversation } from "../auraAiController.js";
import { AuraAIConversation } from "../../models/AuraAI.js";

vi.mock("../../config/db.js", async (original) => ({
  ...await original(),
  isDbConnected: () => true,
}));
const conversation = {
  _id: "synthetic-id", conversationId: "voice-fixture", userId: "guest", guestSessionId: "owner-test",
};
function request(session) {
  return {
    params: { id: conversation.conversationId }, query: { channel: "voice" },
    headers: { "x-guest-session-id": session },
  };
}
function response() {
  const res = { status: vi.fn(), json: vi.fn() };
  res.status.mockReturnValue(res); return res;
}

describe("voice transcript removal", () => {
  afterEach(() => vi.restoreAllMocks());
  it("rejects a request outside the owning guest session without changing any record", async () => {
    vi.spyOn(AuraAIConversation, "findOne").mockReturnValue({ lean: async () => conversation });
    const write = vi.spyOn(AuraAIConversation, "updateOne");
    const res = response();
    await deleteAuraAIConversation(request("other-test"), res, vi.fn());
    expect(res.status).toHaveBeenCalledWith(403);
    expect(write).not.toHaveBeenCalled();
  });
  it("removes only voice turns and regenerates the preview from remaining messages", async () => {
    vi.spyOn(AuraAIConversation, "findOne").mockReturnValue({ lean: async () => conversation });
    const write = vi.spyOn(AuraAIConversation, "updateOne").mockResolvedValue({ matchedCount: 1 });
    const destroy = vi.spyOn(AuraAIConversation, "deleteOne");
    const res = response();
    await deleteAuraAIConversation(request("owner-test"), res, vi.fn());
    expect(destroy).not.toHaveBeenCalled();
    const [filter, ops] = write.mock.calls[0];
    expect(filter).toEqual({ _id: "synthetic-id", userId: "guest", guestSessionId: "owner-test" });
    expect(ops[0].$set.messages.$filter.cond).toEqual({ $ne: [{ $ifNull: ["$$message.channel", "text"] }, "voice"] });
    expect(ops[1].$set.lastMessageText.$substrCP[0].$ifNull[0].$arrayElemAt).toEqual(["$messages.text", -1]);
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ success: true }));
  });
});
