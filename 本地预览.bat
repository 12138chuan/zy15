@echo off
chcp 65001 >nul
title 胃安 v5.4 - 本地预览
cd /d "%~dp0"

echo.
echo   正在启动本地服务器...
echo   浏览器打开后如果没自动跳转，手动访问： http://localhost:8000/
echo   关闭这个窗口即停止服务器。
echo.

start "" "http://localhost:8000/"

where py >nul 2>nul
if %errorlevel%==0 (
  py -m http.server 8000
  goto :eof
)

where python >nul 2>nul
if %errorlevel%==0 (
  python -m http.server 8000
  goto :eof
)

echo   没找到 Python。请安装 Python 后重试，
echo   或者把整个文件夹传到 GitHub Pages 上用 https 访问。
pause
