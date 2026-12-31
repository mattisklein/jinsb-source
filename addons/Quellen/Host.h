#import <Foundation/Foundation.h>

NS_ASSUME_NONNULL_BEGIN

// Nur Werte für den gerade sichtbaren Tab, keine Verweise auf LC-Modelle.
NS_SWIFT_UI_ACTOR NSArray<NSDictionary<NSString *, NSString *> *> * _Nullable MKQVisibleApps(void);
NS_SWIFT_UI_ACTOR BOOL MKQSelect(NSString *tag);
NS_SWIFT_UI_ACTOR BOOL MKQIsSelected(NSString *tag);

NS_ASSUME_NONNULL_END
