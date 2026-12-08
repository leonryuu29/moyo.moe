@echo off
rem 双击打开 moyo 管理台：日志、作品、最近更新、链接、文案、一键发布（关掉这个黑窗口就退出）
chcp 65001 >nul
cd /d "%~dp0"
call npm run studio
pause
