@echo off
setlocal DisableDelayedExpansion
set "JAG_HOME=%~dp0"
set "JAG_JAVA=java"
if defined JAVA_HOME set "JAG_JAVA=%JAVA_HOME%\bin\java.exe"
if not defined SPRING_CONFIG_ADDITIONAL_LOCATION set "SPRING_CONFIG_ADDITIONAL_LOCATION=optional:file:%JAG_HOME:\=/%config/"
"%JAG_JAVA%" -Dfile.encoding=UTF-8 -jar "%JAG_HOME%jag.war" %*
exit /b %ERRORLEVEL%
