-- ServerScriptService only. Enable HTTP requests. Create an experience secret
-- named LANTERN_PLUS_BRIDGE_SECRET matching the Render environment variable.
local Players = game:GetService("Players")
local HttpService = game:GetService("HttpService")
local endpoint = "https://lantern-roblox-live.onrender.com/api/roblox/plus-status"
local function sync(player)
    local ok, result = pcall(function()
        return HttpService:RequestAsync({
            Url = endpoint,
            Method = "POST",
            Headers = {
                ["Content-Type"] = "application/json",
                ["x-lantern-bridge-secret"] = HttpService:GetSecret("LANTERN_PLUS_BRIDGE_SECRET")
            },
            Body = HttpService:JSONEncode({
                userId = tostring(player.UserId),
                subscribed = player.HasRobloxSubscription
            })
        })
    end)
    if not ok or not result.Success then
        warn("LANTERN Roblox Plus verification could not sync")
    end
end
local function track(player)
    task.spawn(sync, player)
    player:GetPropertyChangedSignal("HasRobloxSubscription"):Connect(function()
        task.spawn(sync, player)
    end)
    task.spawn(function()
        while player.Parent == Players do
            task.wait(300)
            if player.Parent == Players then sync(player) end
        end
    end)
end
Players.PlayerAdded:Connect(track)
for _, player in Players:GetPlayers() do track(player) end
