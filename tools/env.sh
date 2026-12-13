# Source before any Gradle/Android command.
# KEY FINDING: forked Gradle daemons get killed in this sandbox; matching
# GRADLE_OPTS to org.gradle.jvmargs makes Gradle run in-process (no fork).
export JAVA_HOME="$HOME/workspace/sa3rati-apk/toolchain/jdk"
export ANDROID_HOME="$HOME/workspace/sa3rati-apk/toolchain/android-sdk"
export ANDROID_SDK_ROOT="$ANDROID_HOME"
export GRADLE_USER_HOME="$HOME/workspace/sa3rati-apk/toolchain/gradle-home"
export PATH="$JAVA_HOME/bin:$ANDROID_HOME/platform-tools:$HOME/workspace/sa3rati-apk/toolchain/gradle-8.13/bin:$PATH"
source "$HOME/workspace/sa3rati-apk/tools/proxy_env.sh"
unset JAVA_TOOL_OPTIONS
export GRADLE_OPTS="-Xms64m -Xmx1024m -XX:MaxMetaspaceSize=384m -Duser.home=/home/hatch -Dfile.encoding=UTF-8 -Duser.country=US -Duser.language=en -Duser.variant"
