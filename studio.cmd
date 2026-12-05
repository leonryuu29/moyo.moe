@echo off
rem 双击打开 moyo 文案编辑器（关掉这个黑窗口就退出）
chcp 65001 >nul
cd /d "%~dp0"
call npm run studio
pause
