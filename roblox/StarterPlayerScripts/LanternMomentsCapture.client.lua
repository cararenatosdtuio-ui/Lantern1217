-- LANTERN : Roblox Live - Moments Capture helper
-- Place this LocalScript in StarterPlayer > StarterPlayerScripts of your own experience.
-- It uses Roblox's official CaptureService and saves the finished clip to the Roblox Captures gallery.
-- The user can then save the clip to their device and upload it to LANTERN LIVE in a browser.

local Players = game:GetService("Players")
local CaptureService = game:GetService("CaptureService")

local player = Players.LocalPlayer
local isRecording = false
local isSaving = false

local gui = Instance.new("ScreenGui")
gui.Name = "LanternMomentsCaptureGui"
gui.ResetOnSpawn = false
gui.Parent = player:WaitForChild("PlayerGui")

local panel = Instance.new("Frame")
panel.Name = "CapturePanel"
panel.AnchorPoint = Vector2.new(0, 1)
panel.Position = UDim2.new(0, 18, 1, -18)
panel.Size = UDim2.fromOffset(260, 142)
panel.BackgroundColor3 = Color3.fromRGB(15, 17, 29)
panel.BorderSizePixel = 0
panel.Parent = gui

local corner = Instance.new("UICorner")
corner.CornerRadius = UDim.new(0, 13)
corner.Parent = panel

local stroke = Instance.new("UIStroke")
stroke.Color = Color3.fromRGB(110, 91, 208)
stroke.Transparency = 0.4
stroke.Parent = panel

local title = Instance.new("TextLabel")
title.BackgroundTransparency = 1
title.Position = UDim2.fromOffset(13, 9)
title.Size = UDim2.new(1, -26, 0, 22)
title.Font = Enum.Font.GothamBold
title.Text = "LANTERN  /  MOMENTS"
title.TextSize = 12
title.TextColor3 = Color3.fromRGB(194, 178, 255)
title.TextXAlignment = Enum.TextXAlignment.Left
title.Parent = panel

local status = Instance.new("TextLabel")
status.BackgroundTransparency = 1
status.Position = UDim2.fromOffset(13, 33)
status.Size = UDim2.new(1, -26, 0, 30)
status.Font = Enum.Font.Gotham
status.Text = "최대 30초의 플레이 영상을 촬영합니다."
status.TextSize = 10
status.TextWrapped = true
status.TextColor3 = Color3.fromRGB(160, 164, 184)
status.TextXAlignment = Enum.TextXAlignment.Left
status.Parent = panel

local recordButton = Instance.new("TextButton")
recordButton.Position = UDim2.fromOffset(13, 75)
recordButton.Size = UDim2.new(1, -26, 0, 42)
recordButton.BackgroundColor3 = Color3.fromRGB(132, 93, 242)
recordButton.BorderSizePixel = 0
recordButton.Font = Enum.Font.GothamBold
recordButton.Text = "●  촬영 시작"
recordButton.TextSize = 12
recordButton.TextColor3 = Color3.new(1, 1, 1)
recordButton.Parent = panel
local buttonCorner = Instance.new("UICorner")
buttonCorner.CornerRadius = UDim.new(0, 9)
buttonCorner.Parent = recordButton

local function setStatus(message, color)
    status.Text = message
    status.TextColor3 = color or Color3.fromRGB(160, 164, 184)
end

local function onCaptureReady(result, videoCapture)
    isRecording = false
    recordButton.Active = true
    recordButton.Text = "●  촬영 시작"
    recordButton.BackgroundColor3 = Color3.fromRGB(132, 93, 242)

    if (result ~= Enum.VideoCaptureResult.Success and result ~= Enum.VideoCaptureResult.TimeLimitReached) or not videoCapture then
        setStatus("촬영에 실패했습니다: " .. tostring(result), Color3.fromRGB(255, 133, 151))
        return
    end

    isSaving = true
    setStatus("촬영 완료! Roblox Captures 갤러리에 저장할까요?", Color3.fromRGB(190, 178, 255))
    CaptureService:PromptSaveCapturesToGallery({ videoCapture }, function(results)
        isSaving = false
        local saved = results[videoCapture]
        if saved then
            setStatus("저장 완료! 기기에 저장한 다음 웹사이트 Moments에 업로드하세요.", Color3.fromRGB(125, 224, 185))
        else
            setStatus("갤러리 저장을 취소했습니다.")
        end
    end)
end

recordButton.Activated:Connect(function()
    if isSaving then
        setStatus("저장 작업이 끝날 때까지 기다려 주세요.")
        return
    end

    if not isRecording then
        local ok, startedResult = pcall(function()
            return CaptureService:StartVideoCaptureAsync(onCaptureReady, {})
        end)
        if not ok then
            setStatus("촬영을 시작하지 못했습니다. 기기/계정 지원 여부를 확인하세요.", Color3.fromRGB(255, 133, 151))
            return
        end
        if startedResult ~= Enum.VideoCaptureStartedResult.Success then
            setStatus("촬영을 시작할 수 없습니다: " .. tostring(startedResult), Color3.fromRGB(255, 133, 151))
            return
        end
        isRecording = true
        recordButton.Text = "■  촬영 종료 및 저장"
        recordButton.BackgroundColor3 = Color3.fromRGB(226, 69, 98)
        setStatus("촬영 중... 다시 누르면 종료합니다. (최대 30초)", Color3.fromRGB(255, 128, 149))
    else
        recordButton.Active = false
        recordButton.Text = "저장 중..."
        setStatus("촬영을 마무리하고 있습니다.")
        local ok, err = pcall(function()
            CaptureService:StopVideoCapture()
        end)
        if not ok then
            isRecording = false
            recordButton.Active = true
            recordButton.Text = "●  촬영 시작"
            setStatus("촬영 종료 오류: " .. tostring(err), Color3.fromRGB(255, 133, 151))
        end
    end
end)
