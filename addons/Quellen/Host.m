#import "Host.h"
@class UIViewController;

// Lokale Typdeklarationen für die öffentliche UIAddOns-Schnittstelle.
// LiveContainer stellt die Klassen bereit, ohne dass wir die App verlinken.
@protocol MKQInfo <NSObject>
- (bool)isHidden;
- (bool)isLocked;
- (NSString *)displayName;
- (NSString *)bundleIdentifier;
- (NSString *)version;
@end

@protocol MKQModel <NSObject>
- (id<MKQInfo>)appInfo;
@end

@protocol MKQTabs <NSObject>
+ (NSArray<id<MKQModel>> *)apps;
+ (BOOL)selectTab:(NSString *)tag;
+ (NSString *)selectedTab;
+ (void)registerTabBarItem:(UIViewController *(^)(void))makeController
                       tag:(NSString *)tag
                tabBarText:(NSString *)text
         tabBarSystemImage:(NSString *)symbol;
@end

@interface NSUserDefaults (MKQScheme)
+ (NSString *)lcAppUrlScheme;
@end

@interface MKQuellenEntry : NSObject
+ (UIViewController *)controller;
@end

static Class<MKQTabs> tabs(void) {
    return (Class<MKQTabs>)NSClassFromString(@"LCUITweakHelper");
}

BOOL MKQSelect(NSString *tag) {
    return [tabs() respondsToSelector:@selector(selectTab:)] && [tabs() selectTab:tag];
}

BOOL MKQIsSelected(NSString *tag) {
    return [tabs() respondsToSelector:@selector(selectedTab)] && [[tabs() selectedTab] isEqualToString:tag];
}

NSArray<NSDictionary<NSString *, NSString *> *> *MKQVisibleApps(void) {
    if (![tabs() respondsToSelector:@selector(apps)]) return nil;
    NSArray *apps = [tabs() apps];
    if (!apps) return nil;
    NSMutableArray *result = [NSMutableArray array];
    for (id<MKQModel> model in apps) {
        if (![model respondsToSelector:@selector(appInfo)]) return nil;
        id<MKQInfo> info = [model appInfo];
        if (![info respondsToSelector:@selector(isLocked)] ||
            ![info respondsToSelector:@selector(isHidden)]) return nil;
        if ([info isLocked] || [info isHidden]) continue;
        if (![info respondsToSelector:@selector(bundleIdentifier)] ||
            ![info respondsToSelector:@selector(displayName)] ||
            ![info respondsToSelector:@selector(version)]) return nil;
        NSString *identifier = [info bundleIdentifier];
        if (!identifier.length) continue;
        [result addObject:@{@"id":identifier, @"name":[info displayName] ?: identifier,
                            @"version":[info version] ?: @"?"}];
    }
    return result;
}

__attribute__((constructor))
static void registerUpdatesTab(void) {
    @autoreleasepool {
        if (![NSUserDefaults respondsToSelector:@selector(lcAppUrlScheme)] ||
            ![[NSUserDefaults lcAppUrlScheme] isEqualToString:@"livecontainer"]) return;
        if (![tabs() respondsToSelector:@selector(registerTabBarItem:tag:tabBarText:tabBarSystemImage:)]) return;
        [tabs() registerTabBarItem:^UIViewController *{ return [MKQuellenEntry controller]; }
                                tag:@"io.github.mattisklein.quellen"
                         tabBarText:@"Updates"
                  tabBarSystemImage:@"arrow.down.circle"];
    }
}
