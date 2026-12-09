-- LANTERN : Roblox Live
-- Place this Script in ServerScriptService.
-- Uses Roblox's official Robux Transfers API. Transfers are processed by Roblox UI.

local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local MarketplaceService = game:GetService("MarketplaceService")
local DataStoreService = game:GetService("DataStoreService")

local receiptStore = DataStoreService:GetDataStore("LanternLiveTransferReceipts_v1")

local requestEvent = ReplicatedStorage:FindFirstChild("LanternRequestRobuxTransfer")
if not requestEvent then
    requestEvent = Instance.new("RemoteEvent")
    requestEvent.Name = "LanternRequestRobuxTransfer"
    requestEvent.Parent = ReplicatedStorage
end

local statusEvent = ReplicatedStorage:FindFirstChild("LanternRobuxTransferStatus")
if not statusEvent then
    statusEvent = Instance.new("RemoteEvent")
    statusEvent.Name = "LanternRobuxTransferStatus"
    statusEvent.Parent = ReplicatedStorage
end

local lastRequestAt = {}
local REQUEST_COOLDOWN_SECONDS = 12

requestEvent.OnServerEvent:Connect(function(sender, receiverUserId, amount)
    if not sender or not sender:IsA("Player") then
        return
    end

    local now = os.clock()
    if lastRequestAt[sender.UserId] and now - lastRequestAt[sender.UserId] < REQUEST_COOLDOWN_SECONDS then
        statusEvent:FireClient(sender, false, "요청이 너무 빠릅니다. 잠시 후 다시 시도해 주세요.")
        return
    end
    lastRequestAt[sender.UserId] = now

    if typeof(receiverUserId) ~= "number" or receiverUserId % 1 ~= 0 or receiverUserId <= 0 then
        statusEvent:FireClient(sender, false, "올바른 Roblox User ID를 입력하세요.")
        return
    end
    if receiverUserId == sender.UserId then
        statusEvent:FireClient(sender, false, "자기 자신에게는 송금할 수 없습니다.")
        return
    end
    if typeof(amount) ~= "number" or amount % 1 ~= 0 or amount < 10 or amount > 500 then
        statusEvent:FireClient(sender, false, "송금 금액은 10~500 Robux 정수여야 합니다.")
        return
    end

    local success, transferRequestId = pcall(function()
        return MarketplaceService:PromptRobuxTransferAsync(sender, receiverUserId, amount)
    end)

    if success then
        statusEvent:FireClient(sender, true, "Roblox 송금 확인 창이 열렸습니다. Roblox 화면에서 내용을 확인하고 결정하세요.")
        print(string.format("[LANTERN LIVE] Transfer request started. Sender=%d Receiver=%d Amount=%d RequestId=%s", sender.UserId, receiverUserId, amount, tostring(transferRequestId)))
    else
        warn("[LANTERN LIVE] Transfer request failed: " .. tostring(transferRequestId))
        statusEvent:FireClient(sender, false, "Roblox에서 송금 요청을 시작하지 못했습니다. Roblox Plus 및 계정 자격 조건을 확인하세요.")
    end
end)

local function recordReceipt(receiptTypeName, receiptInfo)
    local player = Players:GetPlayerByUserId(receiptInfo.PlayerId)
    if not player then
        return Enum.ReceiptDecision.NotProcessedYet
    end

    local requestId = tostring(receiptInfo.TransferRequestId or "")
    if requestId == "" then
        warn("[LANTERN LIVE] Transfer receipt missing TransferRequestId")
        return Enum.ReceiptDecision.NotProcessedYet
    end

    local key = receiptTypeName .. "_" .. requestId
    local ok, saved = pcall(function()
        return receiptStore:UpdateAsync(key, function(previous)
            if previous then
                return previous
            end
            return {
                playerId = receiptInfo.PlayerId,
                transferRequestId = requestId,
                receiptType = receiptTypeName,
                currencySpent = receiptInfo.CurrencySpent,
                recordedAt = os.time()
            }
        end)
    end)

    if not ok then
        warn("[LANTERN LIVE] Could not persist transfer receipt: " .. tostring(saved))
        return Enum.ReceiptDecision.NotProcessedYet
    end

    statusEvent:FireClient(player, true, receiptTypeName == "receiver" and "Robux 송금 수령이 확인되었습니다." or "Robux 송금이 확인되었습니다.")
    print(string.format("[LANTERN LIVE] %s receipt processed for user %d (%s)", receiptTypeName, receiptInfo.PlayerId, requestId))
    return Enum.ReceiptDecision.Processed
end

MarketplaceService:BindReceiptHandler(Enum.ReceiptType.RobuxTransferSender, function(receiptInfo)
    return recordReceipt("sender", receiptInfo)
end)

MarketplaceService:BindReceiptHandler(Enum.ReceiptType.RobuxTransferReceiver, function(receiptInfo)
    return recordReceipt("receiver", receiptInfo)
end)

Players.PlayerRemoving:Connect(function(player)
    lastRequestAt[player.UserId] = nil
end)
