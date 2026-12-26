# Brukes bare hvis iOS-prosjektet lages med CocoaPods i stedet for SPM.
Pod::Spec.new do |s|
  s.name = 'VeikontrollBakgrunn'
  s.version = '1.0.0'
  s.summary = 'Farevarsler med låst skjerm for Veikontroll'
  s.license = { :type => 'Proprietary', :text => 'Veikontroll Live' }
  s.homepage = 'https://github.com/ilievskism/veikontroll-live'
  s.author = 'ilievskism'
  s.source = { :git => 'https://github.com/ilievskism/veikontroll-live.git', :tag => s.version.to_s }
  s.source_files = 'ios/Sources/**/*.swift'
  s.ios.deployment_target = '15.0'
  s.dependency 'Capacitor'
  s.swift_version = '5.9'
end
