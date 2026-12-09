-- LANTERN : Roblox Live donation panel
-- Place this LocalScript in StarterPlayer > StarterPlayerScripts.
-- This panel only requests a transfer. Roblox displays its own official confirmation UI.

local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local player = Players.LocalPlayer
local requestEvent = ReplicatedStorage:WaitForChild("LanternRequestRobuxTransfer")
local statusEvent = ReplicatedStorage:WaitForChild("LanternRobuxTransferStatus")

local gui = Instance.new("ScreenGui")
gui.Name = "LanternLiveDonationGui"
gui.ResetOnSpawn = false
gui.IgnoreGuiInset = true
gui.Parent = player:WaitForChild("PlayerGui")

local panel = Instance.new("Frame")
panel.Name = "DonationPanel"
panel.AnchorPoint = Vector2.new(1, 1)
panel.Position = UDim2.new(1, -22, 1, -22)
panel.Size = UDim2.fromOffset(310, 292)
panel.BackgroundColor3 = Color3.fromRGB(16, 18, 30)
panel.BorderSizePixel = 0
panel.Parent = gui

local corner = Instance.new("UICorner")
corner.CornerRadius = UDim.new(0, 15)
corner.Parent = panel

local stroke = Instance.new("UIStroke")
stroke.Color = Color3.fromRGB(117, 94, 214)
stroke.Transparency = 0.45
stroke.Parent = panel

local function makeLabel(name, text, position, size, fontSize, color)
    local label = Instance.new("TextLabel")
    label.Name = name
    label.Position = position
    label.Size = size
    label.BackgroundTransparency = 1
    label.Font = Enum.Font.Gotham
    label.Text = text
    label.TextSize = fontSize
    label.TextColor3 = color or Color3.fromRGB(238, 237, 248)
    label.TextXAlignment = Enum.TextXAlignment.Left
    label.TextWrapped = true
    label.Parent = panel
    return label
end

local function makeBox(name, placeholder, position)
    local box = Instance.new("TextBox")
    box.Name = name
    box.Position = position
    box.Size = UDim2.new(1, -32, 0, 39)
    box.BackgroundColor3 = Color3.fromRGB(28, 31, 48)
    box.BorderSizePixel = 0
    box.Font = Enum.Font.Gotham
    box.Text = ""
    box.PlaceholderText = placeholder
    box.PlaceholderColor3 = Color3.fromRGB(132, 137, 158)
    box.TextColor3 = Color3.fromRGB(255, 255, 255)
    box.TextSize = 13
    box.ClearTextOnFocus = false
    box.Parent = panel
    local boxCorner = Instance.new("UICorner")
    boxCorner.CornerRadius = UDim.new(0, 8)
    boxCorner.Parent = box
    return box
end

makeLabel("Title", "LANTERN  /  ROBUX SUPPORT", UDim2.fromOffset(16, 14), UDim2.new(1, -32, 0, 24), 13, Color3.fromRGB(187, 169, 255)).Font = Enum.Font.GothamBold
makeLabel("Subtitle", "크리에이터에게 Roblox 공식 송금 보내기", UDim2.fromOffset(16, 41), UDim2.new(1, -32, 0, 22), 10, Color3.fromRGB(157, 161, 180))

local userIdBox = makeBox("CreatorUserId", "받는 사람 Roblox User ID", UDim2.fromOffset(16, 77))
local amountBox = makeBox("Amount", "금액 (10~500 Robux)", UDim2.fromOffset(16, 125))

local sendButton = Instance.new("TextButton")
sendButton.Name = "SendButton"
sendButton.Position = UDim2.fromOffset(16, 176)
sendButton.Size = UDim2.new(1, -32, 0, 39)
sendButton.BackgroundColor3 = Color3.fromRGB(126, 96, 245)
sendButton.BorderSizePixel = 0
sendButton.Font = Enum.Font.GothamBold
sendButton.Text = "Roblox 송금 창 열기"
sendButton.TextSize = 12
sendButton.TextColor3 = Color3.fromRGB(255, 255, 255)
sendButton.Parent = panel
local sendCorner = Instance.new("UICorner")
sendCorner.CornerRadius = UDim.new(0, 9)
sendCorner.Parent = sendButton

local statusLabel = makeLabel("Status", "송금에는 Roblox Plus 및 계정 자격 조건이 적용됩니다.", UDim2.fromOffset(16, 224), UDim2.new(1, -32, 0, 54), 10, Color3.fromRGB(164, 169, 188))

sendButton.Activated:Connect(function()
    local receiverUserId = tonumber(userIdBox.Text)
    local amount = tonumber(amountBox.Text)
    if not receiverUserId or receiverUserId % 1 ~= 0 then
        statusLabel.Text = "올바른 Roblox User ID를 입력하세요."
        return
    end
    if not amount or amount % 1 ~= 0 or amount < 10 or amount > 500 then
        statusLabel.Text = "금액은 10~500 Robux 정수여야 합니다."
        return
    end
    sendButton.Active = false
    sendButton.Text = "요청 중..."
    requestEvent:FireServer(receiverUserId, amount)
end)

statusEvent.OnClientEvent:Connect(function(success, message)
    statusLabel.Text = tostring(message)
    statusLabel.TextColor3 = success and Color3.fromRGB(122, 226, 187) or Color3.fromRGB(255, 132, 150)
    sendButton.Active = true
    sendButton.Text = "Roblox 송금 창 열기"
end)
