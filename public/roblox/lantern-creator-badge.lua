-- LANTERN 100K Creator Badge (community achievement, NOT Roblox official verification).
-- Install this Script in ServerScriptService in a Roblox experience you own/manage.
-- Game Settings > Security > Allow HTTP Requests must be enabled.
-- The public endpoint exposes only whether the Roblox user has earned the community badge.
local Players = game:GetService("Players")
local HttpService = game:GetService("HttpService")
local ENDPOINT = "https://lantern-roblox-live.onrender.com/api/roblox/creator-badge/"
local REFRESH_SECONDS = 180
local BADGE_ID = "lantern-creator-100k"
local badgeState = {}
local checking = {}

local function render(player, character)
    if not character or player.Character ~= character then return end
    local head = character:FindFirstChild("Head") or character:WaitForChild("Head", 10)
    if not head or player.Character ~= character then return end
    local old = head:FindFirstChild("LanternCreatorBadge")
    if old then old:Destroy() end
    if not badgeState[player] then return end
    local gui = Instance.new("BillboardGui")
    gui.Name = "LanternCreatorBadge"
    gui.Size = UDim2.fromOffset(160, 28)
    gui.StudsOffsetWorldSpace = Vector3.new(0, 2.85, 0)
    gui.AlwaysOnTop = true
    gui.MaxDistance = 80
    gui.Adornee = head
    local label = Instance.new("TextLabel")
    label.BackgroundColor3 = Color3.fromRGB(33, 24, 10)
    label.BackgroundTransparency = 0.15
    label.Size = UDim2.fromScale(1, 1)
    label.Font = Enum.Font.GothamBold
    label.Text = "✦ LANTERN 100K"
    label.TextColor3 = Color3.fromRGB(255, 221, 132)
    label.TextScaled = true
    label.Parent = gui
    local corner = Instance.new("UICorner")
    corner.CornerRadius = UDim.new(0, 7)
    corner.Parent = label
    gui.Parent = head
end

local function refresh(player)
    if checking[player] or not player.Parent then return end
    checking[player] = true
    local ok, data = pcall(function()
        return HttpService:JSONDecode(HttpService:GetAsync(ENDPOINT .. tostring(player.UserId)))
    end)
    checking[player] = nil
    if not player.Parent then return end
    if ok and typeof(data) == "table" and tostring(data.userId) == tostring(player.UserId) then
        badgeState[player] = data.eligible == true and typeof(data.badge) == "table" and data.badge.id == BADGE_ID and data.official == false
        player:SetAttribute("LanternCreator100K", badgeState[player])
        task.spawn(render, player, player.Character)
    end
end

local function attach(player)
    player.CharacterAdded:Connect(function(character)
        task.spawn(render, player, character)
    end)
    task.spawn(refresh, player)
end
Players.PlayerAdded:Connect(attach)
Players.PlayerRemoving:Connect(function(player)
    badgeState[player] = nil
    checking[player] = nil
end)
for _, player in Players:GetPlayers() do attach(player) end
while true do
    task.wait(REFRESH_SECONDS)
    for _, player in Players:GetPlayers() do task.spawn(refresh, player) end
end
