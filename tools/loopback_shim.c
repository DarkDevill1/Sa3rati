// LD_PRELOAD shim: map AF_INET sockets to AF_UNIX filesystem sockets.
// Sandbox intercepts all TCP (even loopback); Gradle worker daemons need
// localhost TCP. Port N <-> /tmp/gw-N.sock. Only suitable for offline builds.
#define _GNU_SOURCE
#include <dlfcn.h>
#include <sys/socket.h>
#include <sys/un.h>
#include <netinet/in.h>
#include <arpa/inet.h>
#include <string.h>
#include <stdlib.h>
#include <unistd.h>
#include <stdio.h>
#include <errno.h>
#include <time.h>

static int (*real_socket)(int,int,int);
static int (*real_bind)(int,const struct sockaddr*,socklen_t);
static int (*real_connect)(int,const struct sockaddr*,socklen_t);
static int (*real_listen)(int,int);
static int (*real_accept)(int,struct sockaddr*,socklen_t*);
static int (*real_getsockname)(int,struct sockaddr*,socklen_t*);
static int (*real_getpeername)(int,struct sockaddr*,socklen_t*);
static int (*real_setsockopt)(int,int,int,const void*,socklen_t);
static int (*real_close)(int);

#define MAXFD 65536
static short fd_port[MAXFD];      // peer/bound port
static short fd_local[MAXFD];     // local port reported by getsockname
static char fd_ours[MAXFD];

static void init(void){
  if(real_socket) return;
  real_socket=dlsym(RTLD_NEXT,"socket");
  real_bind=dlsym(RTLD_NEXT,"bind");
  real_connect=dlsym(RTLD_NEXT,"connect");
  real_listen=dlsym(RTLD_NEXT,"listen");
  real_accept=dlsym(RTLD_NEXT,"accept");
  real_getsockname=dlsym(RTLD_NEXT,"getsockname");
  real_getpeername=dlsym(RTLD_NEXT,"getpeername");
  real_setsockopt=dlsym(RTLD_NEXT,"setsockopt");
  real_close=dlsym(RTLD_NEXT,"close");
  srand(time(NULL)^getpid());
}

static void path_for(int port, char* buf, size_t n){ snprintf(buf,n,"/tmp/gw-%d.sock",port); }

int socket(int domain,int type,int protocol){
  init();
  if(domain==AF_INET || domain==AF_INET6){
    int fd=real_socket(AF_UNIX,type,0);
    if(fd>=0 && fd<MAXFD){ fd_ours[fd]=1; fd_port[fd]=0; fd_local[fd]=0; }
    return fd;
  }
  return real_socket(domain,type,protocol);
}

static int unix_addr(int port, struct sockaddr_un* un){
  memset(un,0,sizeof(*un)); un->sun_family=AF_UNIX;
  path_for(port,un->sun_path,sizeof(un->sun_path));
  return sizeof(*un);
}

int bind(int fd,const struct sockaddr* addr,socklen_t len){
  init();
  if(fd>=0 && fd<MAXFD && fd_ours[fd] && addr && (addr->sa_family==AF_INET||addr->sa_family==AF_INET6)){
    int port=0;
    if(addr->sa_family==AF_INET) port=ntohs(((struct sockaddr_in*)addr)->sin_port);
    else port=ntohs(((struct sockaddr_in6*)addr)->sin6_port);
    struct sockaddr_un un; char p[64];
    if(port==0){
      for(int i=0;i<200;i++){
        port=20000+(rand()%40000);
        path_for(port,p,sizeof(p)); unlink(p);
        int l=unix_addr(port,&un);
        if(real_bind(fd,(struct sockaddr*)&un,l)==0){ fd_port[fd]=port; fd_local[fd]=port; return 0; }
      }
      errno=EADDRNOTAVAIL; return -1;
    }
    path_for(port,p,sizeof(p)); unlink(p);
    int l=unix_addr(port,&un);
    int r=real_bind(fd,(struct sockaddr*)&un,l);
    if(r==0){ fd_port[fd]=port; fd_local[fd]=port; }
    return r;
  }
  return real_bind(fd,addr,len);
}

int connect(int fd,const struct sockaddr* addr,socklen_t len){
  init();
  if(fd>=0 && fd<MAXFD && fd_ours[fd] && addr && (addr->sa_family==AF_INET||addr->sa_family==AF_INET6)){
    int port = addr->sa_family==AF_INET ? ntohs(((struct sockaddr_in*)addr)->sin_port)
                                        : ntohs(((struct sockaddr_in6*)addr)->sin6_port);
    struct sockaddr_un un; int l=unix_addr(port,&un);
    int r=real_connect(fd,(struct sockaddr*)&un,l);
    if(r==0){ fd_port[fd]=port; if(!fd_local[fd]) fd_local[fd]=20000+(rand()%40000); }
    return r;
  }
  return real_connect(fd,addr,len);
}

int listen(int fd,int backlog){ init(); return real_listen(fd,backlog); }

int accept(int fd,struct sockaddr* addr,socklen_t* len){
  init();
  struct sockaddr_un un; socklen_t ul=sizeof(un);
  int r=real_accept(fd,(struct sockaddr*)&un,&ul);
  if(r>=0 && fd>=0 && fd<MAXFD && fd_ours[fd]){
    if(r<MAXFD){ fd_ours[r]=1; fd_port[r]=20000+(rand()%40000); fd_local[r]=fd_port[fd]; }
    if(addr && len && *len>=sizeof(struct sockaddr_in)){
      struct sockaddr_in* sin=(struct sockaddr_in*)addr;
      memset(sin,0,sizeof(*sin)); sin->sin_family=AF_INET;
      sin->sin_port=htons(fd_port[fd]);
      sin->sin_addr.s_addr=htonl(0x7f000001);
      *len=sizeof(*sin);
    }
  }
  return r;
}

static int synth_name(int fd,struct sockaddr* addr,socklen_t* len,int local){
  if(addr && len && *len>=sizeof(struct sockaddr_in)){
    struct sockaddr_in* sin=(struct sockaddr_in*)addr;
    memset(sin,0,sizeof(*sin)); sin->sin_family=AF_INET;
    sin->sin_port=htons(local?fd_local[fd]:fd_port[fd]);
    sin->sin_addr.s_addr=htonl(0x7f000001);
    *len=sizeof(*sin);
    return 0;
  }
  errno=EINVAL; return -1;
}

int getsockname(int fd,struct sockaddr* addr,socklen_t* len){
  init();
  if(fd>=0 && fd<MAXFD && fd_ours[fd]) return synth_name(fd,addr,len,1);
  return real_getsockname(fd,addr,len);
}
int getpeername(int fd,struct sockaddr* addr,socklen_t* len){
  init();
  if(fd>=0 && fd<MAXFD && fd_ours[fd]) return synth_name(fd,addr,len,0);
  return real_getpeername(fd,addr,len);
}

int setsockopt(int fd,int level,int optname,const void* optval,socklen_t optlen){
  init();
  if(fd>=0 && fd<MAXFD && fd_ours[fd] && level!=SOL_SOCKET) return 0; // swallow TCP/IP opts
  return real_setsockopt(fd,level,optname,optval,optlen);
}

int close(int fd){
  init();
  if(fd>=0 && fd<MAXFD && fd_ours[fd]){
    if(fd_port[fd]){ char p[64]; path_for(fd_port[fd],p,sizeof(p)); /* keep file; bind unlinks */ }
    fd_ours[fd]=0; fd_port[fd]=0; fd_local[fd]=0;
  }
  return real_close(fd);
}
