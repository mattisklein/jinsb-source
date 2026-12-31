#import "../Host.h"

@interface Fixture : NSObject
@property bool isLocked;
@property bool isHidden;
@end

@implementation Fixture
- (Fixture *)appInfo { return self; }
- (NSString *)displayName { return @"Test"; }
- (NSString *)version { return @"1.0"; }
- (NSString *)bundleIdentifier {
    NSCAssert(!self.isHidden && !self.isLocked, @"Geschützte Einträge dürfen nicht abgefragt werden.");
    return @"test.visible";
}
@end

// Minimales Modell der öffentlichen Host-Schnittstelle für den lokalen Test.
@interface LCUITweakHelper : NSObject
@end

static NSArray *models;
static NSString *tag;
@implementation LCUITweakHelper
+ (NSArray *)apps { return models; }
+ (NSString *)selectedTab { return tag; }
+ (BOOL)selectTab:(NSString *)value {
    if (![value isEqualToString:@"apps"]) return NO;
    tag = value;
    return YES;
}
@end

int main(void) {
    @autoreleasepool {
        NSCAssert(!MKQVisibleApps(), @"Fehlende App-Liste");
        Fixture *locked = [Fixture new];
        locked.isLocked = true;
        Fixture *hidden = [Fixture new];
        hidden.isHidden = true;
        models = @[locked, [Fixture new], hidden];
        NSArray *visible = MKQVisibleApps();
        NSCAssert(visible.count == 1, @"Sichtbarkeit");
        NSCAssert([visible[0][@"id"] isEqualToString:@"test.visible"], @"Bundle-ID");
        models = @[[NSObject new]];
        NSCAssert(!MKQVisibleApps(), @"Unbekannte Schnittstelle");
        NSCAssert(!MKQSelect(@"sources"), @"Tab steht nicht zur Verfügung");
        NSCAssert(MKQSelect(@"apps") && MKQIsSelected(@"apps"), @"Tabwechsel");
        puts("OK · App-Sichtbarkeit und Tabwechsel mit simuliertem Host");
    }
}

// Der SwiftUI-Controller ist im macOS-Testprogramm nicht enthalten.
@interface MKQuellenEntry : NSObject
@end
@implementation MKQuellenEntry
+ (id)controller { return nil; }
@end
